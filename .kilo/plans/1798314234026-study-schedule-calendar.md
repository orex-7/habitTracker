# Plano: Calendário como cronograma de estudos

## Objetivo

Transformar a página `/calendar` de um calendário de eventos genéricos em um
**planejador de blocos de estudo**, sem quebrar a agenda de eventos livres
existente. O usuário cria blocos com matéria, duração, meta opcional e vínculo
opcional a um deck; a visão semanal passa a ser uma grade de horários e o
progresso (planejado vs. concluído) fica visível.

## Decisões (confirmadas com o usuário)

1. **Escopo**: planejador de blocos de estudo.
2. **Modelo de dados**: **estender `ScheduledEvent`** com campos opcionais de
   estudo (sem novo modelo/tabela).
3. **Vínculo com decks**: opcional por bloco (`deckId` nullable, FK para `Deck`).
4. **Visão semanal**: grade de horários (time-grid) com eixo de horas.
5. **Status/progresso**: bloco tem concluído/pendente (`doneAt`) + contagem
   planejada vs. feita.
6. **Onde gerenciar**: os blocos vivem no calendário (criar/editar via modal do
   próprio calendário); `/study` não ganha página nova.

## Modelo de dados

Estender `prisma/schema.prisma` → `ScheduledEvent` (todos nullable/default para
não quebrar eventos livres existentes):

- `kind String @default("event")` — `"event"` (livre) | `"study"` (bloco).
- `deckId String?` + relação `deck Deck? @relation(fields: [deckId], references: [id], onDelete: SetNull)`.
  Adicionar `blocks ScheduledEvent[]` em `Deck`.
- `doneAt DateTime?` — marcado quando o bloco é concluído (hoje, meia-noite UTC).
- `@@index([userId, kind])` (a otimização do range já existe por `[userId, startDate]`).

> Duração é derivada de `startMinutes`/`endMinutes` (já existentes) — não criar
> campo separado. Bloco de estudo sem `endMinutes` ou com duração <= 0 é
> inválido (validar no Zod).

Migração: `npx prisma migrate dev --name study_blocks` + `npx prisma generate`.
Atualizar `prisma/seed.ts` para incluir 1–2 blocos de estudo de exemplo.

## Schemas (`lib/schemas.ts`)

- Estender `eventUpsertSchema`:
  - `kind: z.enum(['event','study']).default('event')`
  - `deckId: z.string().min(1).optional().nullable()`
  - `doneAt: dayKeySchema.optional().nullable()` (ou action dedicada — ver abaixo)
  - `.superRefine`: se `kind === 'study'`, exigir `deckId == null || deckId`
    válido e `endMinutes != null` e `endMinutes > startMinutes` (duração > 0).
- Novo `eventToggleDoneSchema` (ou arg tipado na action) para marcar/desmarcar
  conclusão sem reenviar o form inteiro.
- Novo `studyProgressSchema`? Não — cálculo é derivado, sem persistência.

## Camada de domínio (`lib/calendar.ts`)

- Adicionar `kind` e `doneAt` a `EventInput`/`Occurrence` (propagar na expansão).
- Adicionar `deckId` a `Occurrence` (para vínculo/exibição).
- Nova função pura **`summarizeStudy(occurrences, range)`**: retorna
  `{ plannedMinutes, doneMinutes, plannedBlocks, doneBlocks }` considerando só
  `kind === 'study'` e dias do range. Testável isoladamente.
- Exportar helpers de time-grid: `GRID_START_HOUR`/`GRID_END_HOUR` (ex.: 6–23)
  e `minutesToOffset(minutes, hourHeight)` para posicionar blocos.

## Server Actions (`app/(app)/calendar/actions.ts`)

- `toData` passa a persistir `kind`, `deckId`.
- Validar que `deckId` pertence ao usuário (`prisma.deck.findFirst({ where: { id, userId } })`);
  caso contrário, erro.
- Nova action `setEventDone(id, done: boolean)`: checagem de posse
  (`ownedEventId`) + `updateMany({ data: { doneAt: done ? localDayToDate(todayKey()) : null } })`
  e `revalidatePath('/calendar')`.

## Página (`app/(app)/calendar/page.tsx`)

- Incluir `kind`, `deckId`, `doneAt` no `select`/mapeamento.
- Quando `view === 'week'`, passar dados para o novo time-grid + resumo semanal.
- Ajustar o texto de ajuda ("Clique num dia para criar…", novo texto com bloco de estudo).
- (Opcional) filtro `?kind=study|event|all` via query param.

## Componentes

Novos/alterados em `components/calendar/`:

- **`WeekCalendar.tsx`** → reescrever como **grade de horários**:
  - Coluna de horas à esquerda (06:00–23:00), 7 colunas de dias.
  - Blocos posicionados por `top/height` conforme `startMinutes`/`endMinutes`
    e cor; blocos concluídos com estilo esmaecido/riscado.
  - Blocos sem horário (eventos de dia inteiro) numa faixa "o dia todo" no topo.
  - Botão de "resumo semanal" (via `summarizeStudy`): horas planejadas vs. feitas.
  - Acessibilidade: manter `role="grid"`, `aria-label`, `data-date`/`data-event-id`.
- **`EventModal.tsx`** → adicionar seletor **Tipo** (`Evento` | `Bloco de estudo`):
  - Em "Bloco de estudo": mostrar duração derivada (início→fim), select de
    **deck** (opcional; carregado no server e passado como prop), e exigir fim.
  - Dois botões de edição para exclusão continuam iguais.
  - `EventFormValues` ganha `kind`, `deckId`, `doneAt`.
- **`CalendarCell.tsx`** → opcional: chip de estudo com indicador de concluído
  (ex.: ✓) e duração; manter comportamento atual para eventos.
- **Novo `components/calendar/StudySummary.tsx`** (ou inline no WeekCalendar):
  KPIs de progresso da semana.
- Passar a lista de decks (`{id,name,color}`) da page → `WeekCalendar` →
  `EventModal` (prop `decks`).

## Ordem de execução

1. Schema Prisma + migração + `seed.ts`.
2. `lib/schemas.ts` (kind/deckId/doneAt + superRefine study).
3. `lib/calendar.ts` (EventInput/Occurrence + `summarizeStudy` + helpers de grid).
4. `app/(app)/calendar/actions.ts` (persistência + `setEventDone` + validação deck).
5. `app/(app)/calendar/page.tsx` (fetch decks, mapear campos, passar props).
6. `EventModal.tsx` (tipo/estudo/deck).
7. `WeekCalendar.tsx` time-grid + resumo.
8. `CalendarCell.tsx` (chip estudo) — opcional.
9. Testes novos/ajustados.
10. Rodar verificações.

## Testes

- `lib/calendar.test.ts`: `summarizeStudy` (mistura kind, concluído, range);
  expansão propaga `kind`/`doneAt`/`deckId`.
- `components/calendar/WeekCalendar.test.tsx`: posicionamento por horário,
  bloco concluído, faixa "dia inteiro".
- `components/calendar/EventModal.test.tsx`: alternar tipo para estudo exige fim
  e permite deck; validação de duração.
- Ajustar `CalendarCell.test.tsx` se o chip de estudo mudar.

## Validação (rodar de `AGENTS.md`)

```bash
npx prisma generate
npx prisma db push          # ou migrate deploy em prod
npx tsc --noEmit
npx next lint
npx vitest run
npx next build
```

## Riscos / observações

- **Migrations**: `datasource` está como `postgresql`, mas dev usa SQLite
  (`dev.db`). Confirmar o provider/ambiente antes de rodar `migrate`; em dev
  `db push` é mais seguro.
- **Eventos legacy**: `kind` default `"event"` garante retrocompatibilidade.
- **Deck deletado**: `onDelete: SetNull` mantém o bloco de estudo como estudo
  livre.
- **Fuso horário**: `doneAt` grava dia local via `localDayToDate` (padrão do
  projeto), consistente com `HabitLog`/`ReviewLog`.
- **Time-grid responsivo**: em telas pequenas a grade por horas fica estreita;
  considerar scroll horizontal ou fallback para a lista por dia em `sm:`.

## Fora de escopo

- Geração automática de cronograma a partir dos vencimentos do SRS.
- Nova página `/study/plan`.
- Sincronização/exportação de calendário externo (ICS/Google).
- Notificações/lembretes.
