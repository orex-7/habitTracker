# Plano — Aproximar o módulo de Flashcards do Anki (7 fases independentes)

## Objetivo

Evoluir o módulo de estudo (hoje um revisor SM-2 básico) para o comportamento e a eficiência do Anki,
entregue em **7 fases independentes**. Cada fase é implementável e verificável sozinha; só se inicia a
próxima após confirmação do usuário de que a anterior está concluída.

Cada fase termina com a bateria de verificação do projeto:
`npx tsc --noEmit && npx next lint && npx vitest run && npx next build`.

## Estado atual (ponto de partida)

- `lib/srs.ts`: `applyRating(card, rating)` puro — estados `new|learning|review`, 4 botões,
  `LEARNING_STEPS_MIN=[1,10]`, `MIN_EASE=1.3`, SM-2 simplificado. Retorna `SrsResult { card, dueInDays, isLearningSameDay }`.
- `Card`: `state`, `dueDate` (**meia-noite UTC**, resolução de dia), `interval`, `ease`, `reps`, `lapses`, `learningStep`.
- `Deck`: `name`, `description`, `color`, `createdAt`, `archivedAt`.
- `ReviewLog`: `cardId`, `userId`, `day` (meia-noite UTC), `rating`, `prevState`, `nextState`, `prevInterval`, `nextInterval`, `ease`, `createdAt`. Índices `@@index([userId, day])`, `@@index([cardId])`.
- `lib/decks.ts`: `getStudyQueue(userId, dayKey, deckId?)` (escopo por deck via join; ordena learning→review→new), `getDeckSummaries`, `getStudyOverview`.
- `app/(app)/study/review/actions.ts`: `submitReview` (Zod → ownership → `applyRating` → `$transaction` card.update + reviewLog.create).
- `components/study/ReviewSession.tsx`: fila local, re-enqueue same-day comparando `nextDue === sessionDay`, teclado, tally.
- Padrões do projeto: Server Actions `'use server'` + Zod + `getCurrentUserId()` + `revalidatePath`; páginas `force-dynamic`; datas via `lib/dates.ts`; sem libs novas; Tailwind `ink-*`/`heat-*`; testes de integração batem em Postgres real (skip sem `DATABASE_URL`).

## Decisões de design (já confirmadas com o usuário)

1. **Learning preciso**: campo novo `Card.learningDueAt DateTime?` (vence por timestamp preciso). `Card.dueDate` continua sendo o vencimento por dia (review/forecast) — **duas fontes de verdade isoladas por estado**.
2. **Limites diários derivados do `ReviewLog`** (sem contador materializado).
3. **Contadores independentes**: novos = logs do dia com `prevState='new'`; revisões = logs do dia com `prevState='review'`. Learning fica fora dos dois.
4. **Limites por deck**: `Deck.newPerDay` e `Deck.reviewsPerDay` (0 = ilimitado), editáveis no `DeckForm`.
5. **Limite por deck também na fila mista** (somar limites por deck, como o Anki).
6. **Learning sem polling**: re-enqueue local no cliente; se a sessão fechar, `learningDueAt` futuro faz o cartão reaparecer na próxima montagem.
7. **Leech**: apenas marcar (sem suspensão automática).
8. **Fase 5 usa modelo `Note`** (`Card` gerado de `Note`; migração com backfill dos cards atuais).
9. **FSRS por deck** com `Deck.scheduler: 'sm2' | 'fsrs'`; SM-2 mantido como fallback.
10. Itens fora de escopo (não implementar): import/export `.apkg`, decks aninhados/subdecks, tags, busca avançada, flag colors, sync server.

---

## Fase 1 — Limites diários por deck

**Meta**: limitar quantos cards **novos** e quantas **revisões** entram na fila por deck/dia, como o Anki.

### Schema (`prisma/schema.prisma`)
- `Deck`: adicionar `newPerDay Int @default(20)` e `reviewsPerDay Int @default(200)` (0 = ilimitado).
- Sem novas tabelas. Migração: `npx prisma migrate dev --name study_daily_limits` (usa `DIRECT_URL`).

### Schemas Zod (`lib/schemas.ts`)
- Estender `deckCreateSchema`/`deckUpdateSchema` com `newPerDay` e `reviewsPerDay` (`z.coerce.number().int().min(0).max(9999)`, default 20/200).

### Lógica de limite (`lib/decks.ts`)
- Nova função `getDailyCounters(userId, dayKey, deckId?)`: agrega `ReviewLog` do dia por deck → `{ deckId, newIntroduced, reviewsDone }` usando `prevState` (decisão 3). Uma query `groupBy` por `deckId` + `prevState` (índice `@@index([userId, day])` já existe).
- `getStudyQueue` passa a respeitar limites **inclusive na fila mista (decisão 5)**:
  - Agrupar candidatos por deck; para cada deck, incluir no máx. `max(0, newPerDay - newIntroduced)` novos e `max(0, reviewsPerDay - reviewsDone)` cards em review; learning **sempre** entra (não conta para limites).
  - Ordem final: intercalar respeitando `STATE_ORDER` (learning → review → new) entre decks.
- `getStudyQueue` deve retornar também contadores de exibição: `remainingNew`, `remainingReviews` (para a UI mostrar "novos restantes hoje").

### Actions (`app/(app)/study/decks/actions.ts`)
- `extractInput` inclui `newPerDay`/`reviewsPerDay`; `createDeck`/`updateDeck` persistem os campos.

### UI
- `components/study/DeckForm.tsx`: dois inputs numéricos ("Novos/dia", "Revisões/dia", 0 = ilimitado).
- `app/(app)/study/decks/[id]/page.tsx`: exibir os limites vigentes no cabeçalho do deck.
- `components/study/ReviewSession.tsx`: no cabeçalho, mostrar "Novos restantes hoje: N" quando houver limite.

### Testes
- `lib/decks.test.ts` (novo, integração): cria deck + cards, gera `ReviewLog` com `prevState='new'`/`'review'` e verifica que a fila corta nos limites; que `newPerDay=0`/`reviewsPerDay=0` significam ilimitado; que learning ignora limites.
- `app/(app)/study/actions.test.ts`: estender para `newPerDay`/`reviewsPerDay` em create/update.

### Riscos
- Derivação do log exige que `submitReview` (existente) sempre grave `prevState` correto — já o faz.
- Atenção ao backfill de deck existente: defaults 20/200 aplicam-se automaticamente.

---

## Fase 2 — Learning por minuto (`learningDueAt`)

**Meta**: cartões em learning voltam no intervalo real dos passos (1 min, 10 min), não em dia cheio.

### Schema
- `Card`: adicionar `learningDueAt DateTime?` (null quando não está em learning). Migração `--name study_learning_minutes`.
- `@@index([deckId, learningDueAt])` para o filtro por timestamp.

### Lógica (`lib/srs.ts`)
- `SrsResult` ganha `dueInMinutes?: number` (quando `state='learning'`), além de `dueInDays` (review).
- Regras refletem `LEARNING_STEPS_MIN`:
  - new/again/hard → learning step 0 → `dueInMinutes = LEARNING_STEPS_MIN[0]` (1). `good` → step 1 → `LEARNING_STEPS_MIN[1]` (10) (ou 0 se step já for o último).
  - learning `good` que grada → review (sem min); learning `again` → step 0 (1 min); learning `hard` → passo atual (repete o intervalo do passo atual); learning `easy` → review.
  - `isLearningSameDay` continua true para learning (entra na fila do dia).
- `computeLearningDueAt(now: Date, dueInMinutes: number): Date` → `new Date(now.getTime() + dueInMinutes*60_000)`.

### Actions (`app/(app)/study/review/actions.ts`)
- Ao aplicar rating: se `state='learning'`, gravar `learningDueAt = computeLearningDueAt(new Date(), dueInMinutes)` e manter `dueDate` como hoje (para o cartão aparecer na fila do dia). Se sair de learning → `learningDueAt = null`.

### Fila (`lib/decks.ts`)
- Learning entra na fila quando `learningDueAt IS NULL OR learningDueAt <= now()` (junto com review vencido por dia e novos). Learning pendente (futuro) **sai** da fila.
- Ordenar learning por `learningDueAt ASC` (mais vencido primeiro).

### UI (`components/study/ReviewSession.tsx`)
- Ao avaliar learning: re-enfileirar **localmente** respeitando o intervalo:
  - Se `learningDueAt` futuro, recolocar o card na posição correta da fila local (após os demais) e mostrar badge "volta em ~Xmin".
  - Sem polling (decisão 6). Se a sessão terminar antes, o `learningDueAt` já persistido cobre a próxima montagem.
- `submitReview` retorna `nextLearningAt?: string` (ISO) e a UI usa isso em vez do heurístico `nextDue === sessionDay` para learning.

### Testes
- `lib/srs.test.ts`: passos de learning retornam `dueInMinutes` corretos; graduação limpa learning; `computeLearningDueAt`.
- `app/(app)/study/review/actions.test.ts`: `submitReview` em learning grava `learningDueAt`; ao graduar, `learningDueAt` fica null.
- `lib/decks.test.ts`: card learning com `learningDueAt` futuro **não** aparece na fila; vencido aparece primeiro.

### Riscos
- Resolução de minuto × fusos: `learningDueAt` é timestamp absoluto (UTC), sem ambiguidade — comparação sempre com `now()` real.
- Não quebrar a semântica de `dueDate` (dia) usada pelas Fases 3 e 1.

---

## Fase 3 — Forecast de vencimentos + retenção

**Meta**: prever carga futura e mostrar retenção real, usando o `ReviewLog` existente.

### Lógica (`lib/stats.ts` ou novo `lib/forecast.ts`, puro)
- `buildForecast(cards, todayKey, horizonDays=30)` → `{ day: DayKey, review: number, learning: number }[]`:
  - Conta cards por `dueDate` nos próximos N dias (review/new que vão vencer).
- `computeRetention(logs, sinceKey?)` → `{ overall: number, byRating: Record<Rating, number>, total: number }`:
  - Retenção = `(good + easy) / total` sobre `prevState='review'` (revisões reais); também expor por deck.

### Queries (`lib/decks.ts`)
- `getForecast(userId, todayKey, deckId?)` — agrupa `dueDate` dos cards nos próximos N dias escopado por usuário.
- `getRetention(userId, sinceKey?, deckId?)` — agrega `ReviewLog` por rating.
- `getStudyOverview` inclui `retentionToday` e `dueNext7Days`.

### UI
- `app/(app)/study/page.tsx`: card "Previsão (30 dias)" com mini-barras (Tailwind `heat-*`, sem lib de gráfico) e KPI "Retenção".
- `app/(app)/study/decks/[id]/page.tsx`: forecast do deck + retenção do deck.
- Componente `components/study/ForecastBars.tsx` (client-free, puro server) para as barras.

### Testes
- `lib/forecast.test.ts`: `buildForecast` distribui cards corretamente; `computeRetention` trata logs vazios e só conta `prevState='review'`.

### Riscos
- Retenção com poucos dados é ruidosa — exibir "*" quando `total < 20` (nota na UI).

---

## Fase 4 — Undo da última avaliação

**Meta**: desfazer a última nota da sessão (como `Ctrl+Z` do Anki).

### Lógica
- No cliente: manter pilha `lastRatings: { cardId, snapshot }[]`; desfazer **localmente** a fila e reverter via action.
- Nova Server Action `undoLastReview(cardId)` em `review/actions.ts`:
  - Garante ownership; no `$transaction`: reverte o `Card` para os valores do último `ReviewLog` do card (`prevState`, `prevInterval`, `ease`), `delete` do último log do card **do dia**, e recalcula `dueDate`/`learningDueAt` a partir do estado anterior.
  - Limitação: reverte o último log do card no dia do usuário; se não houver log do dia → `{ ok:false }`.
  - `revalidatePath('/study')`.

### UI (`ReviewSession.tsx`)
- `setIndex(index-1)`, remove o card re-enfileirado se houver, decrementa `tally`, e chama `undoLastReview`.
- Atalho `Ctrl+Z`/`Cmd+Z`; botão "Desfazer" visível quando `index>0`.

### Testes
- `review/actions.test.ts`: `undoLastReview` restaura estado/intervalo/ease, remove o log criado e respeita ownership; falha sem log do dia.

### Riscos
- Reversibilidade do re-enqueue local: guardar o snapshot exato ao avaliar para reverter fila sem lugar incerto.

---

## Fase 5 — Note types: basic / reversed / cloze (modelo `Note`) ✅ concluída

**Meta**: introduzir `Note` (como o Anki) gerando 1..N `Card`.

### Schema (migração com backfill — a mais delicada)
- Novo `model Note { id, deckId, type: String, fields: Json/Json?, createdAt, updatedAt, deck, cards[] }`.
  - `type ∈ {basic, basic_reversed, cloze}` (validado por Zod).
  - `fields`: `{ front, back }` (basic/reversed) ou `{ text }` (cloze).
- `Card` passa a ter `noteId String` (obrigatório) e `ordinal Int` (posição dentro da note); `front`/`back` tornam-se **derivados** (mantidos como snapshot renderizado para não reescrever a leitura) — decidir em implementação se coluna persiste ou vira computada na query.
- **Backfill**: para cada `Card` existente, criar `Note{type:'basic', fields:{front,back}}` e ligar o Card (`noteId`, `ordinal=0`). Fazer em migração SQL após criar a coluna nullable, depois tornar não-nula.
- Índices: `Note @@index([deckId])`, `Card @@index([noteId, ordinal])`.

### Lógica (`lib/notes.ts`, puro/testável)
- `generateCards(note)` → lista de `{ front, back, ordinal }`:
  - `basic`: 1 card (front → back).
  - `basic_reversed`: 2 cards (front→back e back→front).
  - `cloze`: parseia `{{cN::texto}}`; um card por `N` distinto, com `front` = texto com o grupo N oculto e `back` = texto revelado.
- `renderCloze(text, n)` puro.

### Actions (`cards/actions.ts` → reescrita sobre notes)
- `createNote(_prev, formData)`: valida `noteCreateSchema` (`deckId`, `type`, campos), cria a `Note` e, na mesma `$transaction`, os `Card` via `generateCards`. Ownership do deck.
- `updateNote(noteId, _prev, formData)`: atualiza campos e **regenera** os cards (delta de ordinais: preserva o estado SRS dos cards com ordinal existente, cria/remove os que mudaram).
- `deleteNote(noteId)` (cascade cards).
- Manter `createCard`/`updateCard` como atalho básico que cria uma Note `basic` (compatibilidade da UI atual).

### UI
- `components/study/CardForm.tsx` ganha seletor de tipo; para cloze, teclado de inserção `{{c1::}}`.
- `app/(app)/study/decks/[id]/page.tsx`: agrupar a tabela por Note (badge do tipo, N cards).
- `ReviewSession` inalterado (continua lendo `front`/`back` renderizados).

### Testes
- `lib/notes.test.ts`: `generateCards` para basic (1), reversed (2), cloze (N grupos; texto oculto/revelado corretos).
- `cards/actions.test.ts`: create de cada tipo gera nº certo de cards; update regenera preservando estado SRS; delete cascata.

### Riscos
- Migração com backfill em dados existentes (cards órfãos → notas basic). Rodar em cópia/teste antes.
- Regeneração de cards em update pode perder histórico: preservar por `ordinal` e re-ligar `ReviewLog` ao `Card` mantido.

---

## Fase 6 — Fuzz de intervalos + leech ✅ concluída

**Meta**: evitar cartões "grudados" (fuzz ±5%) e sinalizar leeches.

### Lógica (`lib/srs.ts`)
- `applyFuzz(interval, seed?)`: aplica ±5% (mín. 1 dia) ao intervalo de review, determinístico por `card.id` (hash) para reprodutibilidade/testes. Aplicado só em review good/easy/hard (não em learning/graduação).
- **Leech**: sem suspensão (decisão 7). `isLeech = lapses >= leechThreshold`.
  - `Deck.leechThreshold Int @default(8)` (migração `--name study_leech`).
  - Em review `again`: se `lapses+1 >= threshold`, marcar via flag derivado (não há coluna; derivar de `lapses` e do threshold do deck na leitura). Opcional: gravar `ReviewLog` normalmente (já ocorre).

### UI
- `ReviewSession.tsx`: badge "Leech" quando o card atual é leech; sugestão "reformule este cartão".
- `app/(app)/study/decks/[id]/page.tsx`: selo "Leech" nas linhas com `lapses >= threshold`; filtro visual com `heat-*`.

### Testes
- `lib/srs.test.ts`: fuzz dentro de ±5% e idempotente por seed; nunca < 1 dia.
- Integração: `isLeech` verdadeiro no threshold; thresholds por deck.

### Riscos
- Fuzz muda intervalos já calculados — aplicar **depois** do cálculo base, não no cálculo do ease.

---

## Fase 7 — FSRS por deck

**Meta**: oferecer o agendador FSRS por deck, mantendo SM-2 como fallback.

### Schema (migração `--name study_fsrs`)
- `Deck.scheduler String @default("sm2")` (`sm2 | fsrs`, validado por Zod).
- `Card`: `stability Float?`, `difficulty Float?`, `lastReviewAt DateTime?` (usados só no FSRS).
- `ReviewLog`: `elapsedDays Float?` e `scheduledDays Float?` (dados para otimização FSRS).

### Lógica (`lib/fsrs.ts`, puro)
- `applyRatingFSRS(card, rating, now, params)` retornando o **mesmo `SrsResult`** de SM-2 (interface comum).
- Implementar FSRS (Fórmulas FSRS-4.5/5 com pesos default) — `retrievability`, atualização de `stability`/`difficulty`, `nextInterval` por rating. Parâmetros default embutidos (otimização por usuário pode vir depois, fora desta fase).
- `lib/srs.ts` passa a ter um despachante: `applyRating(card, rating, { scheduler, params })` → chama `applyRatingSM2` ou `applyRatingFSRS` (rename da atual para `applyRatingSM2`, mantendo `applyRating` como fachada).

### Actions
- `submitReview` lê `deck.scheduler` e chama o despachante; grava `stability/difficulty/lastReviewAt` quando FSRS.
- `DeckForm` ganha seletor "Agendador: SM-2 | FSRS".

### UI
- `app/(app)/study/decks/[id]/page.tsx`: mostrar o agendador ativo.
- (Opcional) `ReviewSession`: exibir "previsão: X dias" usando o intervalo calculado (já disponível no retorno).

### Testes
- `lib/fsrs.test.ts`: transições new/learning/review com FSRS; monotonicidade (good > hard > again no intervalo); estabilidade cresce com acertos, cai com lapse.
- Integração: `submitReview` com deck FSRS grava `stability/difficulty`; deck SM-2 não grava.

### Riscos
- FSRS é uma reescrita do núcleo — **não** alterar o comportamento SM-2 existente (fallback obrigatório).
- Cross-check com a especificação FSRS pública; validar contra valores de referência conhecidos nos testes.

---

## Ordem de execução e dependências

```
Fase 1 (limites)      → independente
Fase 2 (learning min) → independente (não quebra dueDate)
Fase 3 (forecast)     → depende de ReviewLog (já existe); beneficia-se de dueDate estável
Fase 4 (undo)         → depende do formato de ReviewLog (Fase 1/2 não alteram log além de campos FSRS da Fase 7)
Fase 5 (Note)         → refatora Card; executar depois de 1–4 para não reinventar backfill
Fase 6 (fuzz/leech)   → depende de srs.ts estável (após 2)
Fase 7 (FSRS)         → por último; fachada sobre srs.ts já refatorado
```

Cada fase: implementar → rodar a bateria de verificação → **parar e aguardar confirmação do usuário** →
seguir para a próxima.

## Validação global (a cada fase)

```bash
npx tsc --noEmit
npx next lint
npx vitest run
npx next build
```

## Convenções obrigatórias (todas as fases)

- Datas: `lib/dates.ts` (`fromDayKey`/`toDayKey`/`addUtcDays`/`todayKey`); `learningDueAt` é timestamp absoluto.
- Ownership em toda query (`where: { id, userId }` ou join no deck).
- Zod em `lib/schemas.ts`; estados/ratings como strings validadas.
- Server Actions + `revalidatePath`; páginas `force-dynamic`.
- Sem libs novas; Tailwind `ink-*`/`heat-*`.
- Migrações via `prisma migrate dev` (usa `DIRECT_URL` no Neon).
