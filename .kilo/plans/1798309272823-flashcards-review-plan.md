# Plano — Revisão com Flashcards (SM-2 simplificado)

## Objetivo

Adicionar um módulo de **repetição espaçada estilo Anki** ao app Heatmap de Hábitos:
o usuário cria **Decks** e **Cards** (frente/verso) manualmente e revisa uma **fila
diária** com 4 botões de nota (Again / Hard / Good / Easy), com passos de aprendizado
e intervalos crescentes (SM-2 simplificado).

## Decisões já tomadas

- **Fonte dos cartões:** criação manual de decks e cartões na própria app.
- **Algoritmo:** SM-2 simplificado com 4 botões + estados New → Learning → Review.
- **Escopo da v1:** sessão de estudo + gestão de decks/cartões + KPIs básicos por deck.
- **Banco:** PostgreSQL (Neon). Schema já usa `provider = "postgresql"`; migração via `prisma migrate`.

## Convenções do projeto a respeitar

- Datas como **dia local** `yyyy-MM-dd` convertido para **meia-noite UTC** via
  `lib/dates.ts` (`fromDayKey`, `toDayKey`, `addUtcDays`). Ver `lib/dates.ts:20`.
- Auth: `getCurrentUserId()` (`lib/auth.ts`) em toda página/action.
- Isolamento por `userId` em toda query (`where: { id, userId }` ou helper de ownership).
- Validação com **Zod** em `lib/schemas.ts`.
- Server Actions (`'use server'`) + `revalidatePath`; páginas com `force-dynamic`.
- Imports absolutos `@/*`; Tailwind com temas `ink-*` / `heat-*` (sem libs de UI novas).
- Verificação: `npx tsc --noEmit`, `npx next lint`, `npx vitest run`, `npx next build`.

---

## Parte 1 — Modelo de dados (`prisma/schema.prisma`)

Adicionar 3 modelos e relações no `User`.

```prisma
// adicionar em User:
  decks   Deck[]
  reviews ReviewLog[]

model Deck {
  id          String   @id @default(cuid())
  userId      String
  name        String
  description String?
  color       String   @default("#1c7ed6")
  createdAt   DateTime @default(now())
  archivedAt  DateTime?
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  cards       Card[]
  @@index([userId])
}

model Card {
  id        String    @id @default(cuid())
  deckId    String
  front     String
  back      String
  createdAt DateTime  @default(now())
  // Estado SRS
  state       String   @default("new")   // new | learning | review
  dueDate     DateTime @default(now())   // meia-noite UTC
  interval    Int      @default(0)       // dias (estado review)
  ease        Float    @default(2.5)     // ease factor, min 1.3
  reps        Int      @default(0)
  lapses      Int      @default(0)
  learningStep Int     @default(0)       // índice do passo de aprendizado
  updatedAt   DateTime @updatedAt
  deck        Deck     @relation(fields: [deckId], references: [id], onDelete: Cascade)
  reviews     ReviewLog[]
  @@index([deckId, dueDate])
  @@index([state])
}

model ReviewLog {
  id        String   @id @default(cuid())
  cardId    String
  userId    String
  day       DateTime // dia local (UTC midnight) da revisão
  rating    String   // again | hard | good | easy
  prevState String
  nextState String
  prevInterval Int
  nextInterval Int
  ease      Float
  createdAt DateTime @default(now())
  card      Card     @relation(fields: [cardId], references: [id], onDelete: Cascade)
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId, day])
  @@index([cardId])
}
```

- Estados/ratings como **strings validadas por Zod** (mesma decisão do projeto para
  `targetFrequency`/`frequency`, ver `lib/schemas.ts:4`).
- `dueDate` na mesma base de `HabitLog.date` (meia-noite UTC).

Comando: `npx prisma migrate dev --name flashcards && npx prisma generate`.

---

## Parte 2 — Lógica SRS pura (`lib/srs.ts`)

Novo módulo sem dependências de framework, totalmente testável.

```ts
export type Rating = 'again' | 'hard' | 'good' | 'easy';
export type CardState = 'new' | 'learning' | 'review';

export interface SrsCard {
  state: CardState;
  interval: number;   // dias
  ease: number;
  reps: number;
  lapses: number;
  learningStep: number;
}

export interface SrsResult {
  card: SrsCard;
  dueInDays: number;        // para computeDueDate
  isLearningSameDay: boolean; // true = revisar no mesmo dia
}
```

Regras (SM-2 simplificado):

- **Learning steps em minutos:** `[1, 10]` (constante `LEARNING_STEPS_MIN`).
- **Cartão `new`** (primeira resposta):
  - `again` → learning, step 0 (due hoje).
  - `hard` → learning, step 0, due hoje (repete o passo atual).
  - `good` → learning, step 1 (due hoje, +10min).
  - `easy` → review, interval = `EASY_INTERVAL` (4 dias), ease inalterado.
- **Cartão `learning`:**
  - `good`: avança step; se passar do último passo → vira `review` com
    `interval = GRADUATING_INTERVAL` (1 dia).
  - `again`: volta ao step 0, due hoje.
  - `hard`: permanece no step atual, due hoje.
  - `easy`: gradua imediatamente para `review` com intervalo de `EASY_INTERVAL`.
- **Cartão `review`:** SM-2 clássico sobre o `ease`:
  - `again`: lapse (`lapses++`), ease `-= 0.20` (min 1.3), volta para `learning`
    step 0, due hoje.
  - `hard`: `interval = ceil(interval * 1.2)`, ease `-= 0.15`.
  - `good`: `interval = ceil(interval * ease)`.
  - `easy`: `interval = ceil(interval * ease * 1.3)`, ease `+= 0.15`.
  - `interval` mínimo 1 dia ao sair do review; `reps++` em good/hard/easy.

`applyRating(card: SrsCard, rating: Rating): SrsResult` retorna o novo estado e se o
cartão deve voltar para a fila no mesmo dia.

`computeDueDate(todayKey: DayKey, dueInDays: number): Date` usa `fromDayKey` +
`addUtcDays` para produzir meia-noite UTC.

Exportar constantes para uso em testes e no seed.

---

## Parte 3 — Schemas Zod (`lib/schemas.ts`)

```ts
export const cardRatingSchema = z.enum(['again', 'hard', 'good', 'easy']);
export const cardStateSchema = z.enum(['new', 'learning', 'review']);

export const deckCreateSchema = z.object({
  name: z.string().trim().min(1, 'Informe um nome').max(60),
  description: z.string().trim().max(200).optional().or(z.literal('').transform(() => undefined)),
  color: hexColor.default('#1c7ed6'),
});

export const cardCreateSchema = z.object({
  deckId: z.string().min(1),
  front: z.string().trim().min(1, 'Informe a frente').max(2000),
  back: z.string().trim().min(1, 'Informe o verso').max(2000),
});

export const cardUpdateSchema = cardCreateSchema.partial().extend({ deckId: z.string().min(1) });

export const reviewSubmitSchema = z.object({
  cardId: z.string().min(1),
  rating: cardRatingSchema,
});
```

---

## Parte 4 — Server Actions (`app/(app)/study/`)

### `app/(app)/study/decks/actions.ts` — gestão de decks
Padrão idêntico a `app/(app)/habits/actions.ts:25`:
- `createDeck(_prev: FormState, formData)`: valida `deckCreateSchema`, `getCurrentUserId`,
  `prisma.deck.create`, `revalidatePath('/study')`, `redirect('/study')`.
- `updateDeck(deckId, _prev, formData)` com `updateMany where { id, userId }`.
- `setDeckArchived(deckId, archived)`.
- `deleteDeck(deckId)` (cascade remove cards/reviews).

### `app/(app)/study/cards/actions.ts` — gestão de cartões
- `createCard(_prev, formData)`: valida `cardCreateSchema`, confirma que o deck
  pertence ao usuário (`ownedDeckId`, espelhando `ownedHabitId` em
  `app/(app)/logs/actions.ts:15`), cria `Card` com defaults (state `new`, due hoje).
- `updateCard(cardId, _prev, formData)`: ownership via join com deck do usuário.
- `deleteCard(cardId)`.

### `app/(app)/study/review/actions.ts` — submissão de revisão
- `submitReview(input: unknown): Promise<ReviewActionResult>`
  - valida `reviewSubmitSchema`;
  - carrega o card garantindo ownership (deck.userId === userId);
  - aplica `applyRating` (`lib/srs.ts`);
  - em transação (`prisma.$transaction`): `card.update` + `prisma.reviewLog.create`
    registrando `day = fromDayKey(localDayKey())`, rating, estados/anterior e novo
    intervalo;
  - `revalidatePath('/study')`; retorna o novo estado e próximo due para a UI.

Interface: `ReviewActionResult { ok: boolean; error?: string; nextDue?: string; state?: CardState }`.

---

## Parte 5 — Queries/fila (`lib/srs.ts` ou `lib/decks.ts`)

Função de fila no servidor (usada pelos Server Components):

```ts
export async function getStudyQueue(userId: string, dayKey: DayKey, deckId?: string)
```

- Busca cards do usuário (via deck) com `dueDate <= fromDayKey(dayKey)`.
- Ordena: **learning/again primeiro**, depois review vencidos, depois new.
- Retorna `{ id, front, back, deckName, deckColor, state }[]`.
- KPIs por deck: `prisma.card.groupBy({ by: ['state'] })` filtrado por decks do
  usuário, e contagem de vencidos (`dueDate <= hoje`).

---

## Parte 6 — UI (rotas em `app/(app)/study/`)

Aproveitar o layout existente `app/(app)/layout.tsx:11` — **adicionar link "Estudo"**
no `<nav>`.

1. **`app/(app)/study/page.tsx`** (Server, `force-dynamic`):
   - Lista de decks (nome, cor, nº de cartões por estado, vencidos hoje).
   - KPIs gerais: total de cartões, vencidos hoje, novos.
   - Botão "Novo deck" → `/study/decks/new`.
   - Botão "Estudar" → `/study/review`.
2. **`app/(app)/study/decks/new/page.tsx`** + `components/study/DeckForm.tsx`
   (`useFormState`, espelhando `components/habits/HabitForm.tsx`).
3. **`app/(app)/study/decks/[id]/page.tsx`** (Server): cartões do deck em tabela,
   botão "Novo cartão".
4. **`app/(app)/study/decks/[id]/cards/new/page.tsx`** (ou formulário inline) +
   `components/study/CardForm.tsx` (frente/verso).
5. **`app/(app)/study/review/page.tsx`** (Server): monta a fila do dia e passa para
   `components/study/ReviewSession.tsx`.
6. **`components/study/ReviewSession.tsx`** (`'use client'`):
   - Estado local: índice atual, `revealed` (mostrar verso).
   - Mostra frente; botão/Espaço **"Mostrar resposta"**.
   - Revelado: mostra verso + 4 botões **Again / Hard / Good / Easy**
     (cores: vermelho/laranja/verde/azul via classes `heat-*` ou utilitárias).
   - Atalhos de teclado: Espaço revela; `1..4` ou `A/H/G/E` avaliam; `Esc` sai.
   - Ao avaliar: chama `submitReview` com `useTransition`; se `nextDue` = hoje,
     recoloca o cartão no fim da fila local; senão avança.
   - Ao esvaziar a fila: tela "Sessão concluída" com contagem por rating.
   - `useToday()` para a chave do dia (evita descompasso de hidratação, `lib/useToday.ts`).

---

## Parte 7 — Seed (`prisma/seed.ts`)

Estender o seed do usuário demo (determinístico, sem alterar o PRNG existente):
- Criar 1–2 **decks** (ex.: "Inglês — Vocabulário", "Biologia").
- Criar ~10 cartões por deck (`front`/`back`), variando `state`:
  alguns `new`, alguns `review` com `dueDate` = hoje e passado (para a fila do dia
  ter conteúdo imediato), 1 em `learning`.
- Limpar decks do usuário demo antes de recriar (espelhando o padrão de
  `deleteMany` já usado para habits no seed).

---

## Parte 8 — Testes (`lib/srs.test.ts`, actions)

- `lib/srs.test.ts` (Vitest, puro):
  - new + good/hard/again/easy transições e DUe.
  - learning: progressão de steps, graduação, `again` volta ao step 0.
  - review: cálculo de intervalo por rating, limites de ease (>= 1.3), lapse em `again`.
  - `computeDueDate` respeitando base UTC (`addUtcDays`).
- Teste de integração da action de revisão (espelhando
  `app/(app)/logs/actions.test.ts`): `submitReview` atualiza o card, cria `ReviewLog`
  e respeita ownership (falha para card de outro usuário).
- Se viável, teste da fila `getStudyQueue` (ordenação learning > review > new).

---

## Ordem de execução

1. Schema + `prisma migrate dev --name flashcards` + `prisma generate`.
2. `lib/srs.ts` + `lib/srs.test.ts`.
3. Zod schemas em `lib/schemas.ts`.
4. Server Actions (`decks`, `cards`, `review`).
5. `getStudyQueue` / KPIs.
6. UI: link no nav, `/study` (lista), formulários de deck/card, `ReviewSession`.
7. Seed estendido.
8. Verificação completa (typecheck, lint, vitest, build).

## Riscos e cuidados

- **Datas**: nunca usar `new Date()` puro para dias — sempre `lib/dates.ts` +
  `useToday()` no cliente, senão a fila "de hoje" desloca por fuso do servidor.
- **Ownership**: toda action de card precisa validar `deck.userId` (não só `card.deckId`).
- **Fila no mesmo dia**: Ao avaliar `again`/learning numa sessão, o cartão deve
  reaparecer; sem isso o "learning" fica inútil. Tratar no estado local do cliente.
- **Migração em Neon**: usar `DIRECT_URL` (já configurado no datasource) para migrações;
  pool via `DATABASE_URL` em runtime.
- **Sem libs novas**: formulários com `useFormState`/`useTransition`; sem UI kit.

## Validação final

```bash
npx tsc --noEmit
npx next lint
npx vitest run
npx next build
```

## Fora de escopo (v1)

- Importar/exportar `.apkg` do Anki.
- Cartões cloze, imagens/áudio, tags.
- Gráficos de previsão futura / heatmap dedicado de revisões.
- Tipos de nota/servidor de sincronização.

## Arquivos afetados (resumo)

- Alterar: `prisma/schema.prisma`, `lib/schemas.ts`, `prisma/seed.ts`,
  `app/(app)/layout.tsx` (link no nav).
- Criar: `lib/srs.ts`, `lib/srs.test.ts`, `app/(app)/study/page.tsx`,
  `app/(app)/study/decks/actions.ts`, `app/(app)/study/cards/actions.ts`,
  `app/(app)/study/review/actions.ts`, `app/(app)/study/decks/new/page.tsx`,
  `app/(app)/study/decks/[id]/page.tsx`, `app/(app)/study/review/page.tsx`,
  `components/study/DeckForm.tsx`, `components/study/CardForm.tsx`,
  `components/study/ReviewSession.tsx`, `components/study/DeckCard.tsx`.
