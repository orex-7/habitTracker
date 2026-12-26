# Heatmap de Hábitos

Aplicação web para registrar hábitos diários e visualizá-los em um heatmap
estilo "GitHub contributions" (grade semanas × dias, cor por progresso).

## Stack

- **Next.js (App Router)** + TypeScript + Tailwind CSS
- **Heatmap próprio** (SVG/divs, sem biblioteca de heatmap)
- **Recharts** para gráficos auxiliares; **date-fns** (locale pt-BR) para datas
- **Backend**: Route Handlers / Server Actions do próprio Next
- **Prisma** com **PostgreSQL** (produção/Vercel e dev) — migrations versionadas em `prisma/migrations`
- **Auth.js (NextAuth) credentials** + **Zod** para validação
- **Testes**: Vitest + Testing Library

## Pré-requisitos

- Node.js >= 20
- Um banco **PostgreSQL** (local via Docker, ou Vercel Postgres / Neon / Supabase)

## Bootstrap

```bash
npm install
cp .env.example .env          # ajuste DATABASE_URL e AUTH_SECRET
npx prisma migrate deploy     # aplica as migrations no banco
npm run db:seed               # dados de exemplo (3 hábitos, ~840 logs)
npm run dev                   # http://localhost:3000
```

Postgres local rápido via Docker:

```bash
docker run --name heatmap-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=heatmap -p 5432:5432 -d postgres:16
# DATABASE_URL="postgresql://postgres:postgres@localhost:5432/heatmap"
```

## Scripts

| Comando             | Descrição                                    |
| ------------------- | -------------------------------------------- |
| `npm run dev`       | Servidor de desenvolvimento                  |
| `npm run build`     | Build de produção (roda `prisma generate`)   |
| `npm run lint`      | ESLint (next lint)                           |
| `npm run format`    | Prettier (write)                             |
| `npm run typecheck` | `tsc --noEmit`                               |
| `npm run test`      | Vitest                                       |
| `npm run db:generate`| Gera o Prisma Client                        |
| `npm run db:migrate`| Cria migração em dev                         |
| `npm run db:deploy` | Aplica migrations (`prisma migrate deploy`)  |
| `npm run db:seed`   | Popula dados de exemplo                      |
| `npm run db:studio` | Prisma Studio                                |

## Deploy (Netlify)

O app usa **PostgreSQL** (SQLite não persiste no filesystem efêmero).

1. **Crie um banco Postgres** — Neon (recomendado), Supabase etc. No Neon,
   copie as **duas URLs** em Connection string:
   - **pooled** (host com `-pooler`) → `DATABASE_URL`
   - **direct** (host sem `-pooler`) → `DIRECT_URL`
2. **Importe o repositório** no Netlify. O `netlify.toml` já define o build,
   o `NODE_VERSION` e o plugin oficial do Next
   (`@netlify/plugin-nextjs`).
3. **Variáveis de ambiente** (Site configuration → Environment variables), para
   Production e Deploy previews:
   - `DATABASE_URL` — URL *pooled* (SSL, ex.: `?sslmode=require`)
   - `DIRECT_URL` — URL *direta* (sem o `-pooler`), usada pelas migrations
   - `AUTH_SECRET` — segredo forte aleatório (base64, 32 bytes)
   - `AUTH_TRUST_HOST` — `true`
4. **Migrations**: o comando de build do `netlify.toml` já roda
   `prisma migrate deploy` antes do `next build`, aplicando o schema
   automaticamente em cada deploy (idempotente). Para aplicar manualmente
   (ex.: primeira vez), com `DIRECT_URL` apontando para o banco:
   ```bash
   npm run db:deploy
   ```
5. **Seed opcional**: `npm run db:seed` contra o banco de produção (só se quiser
   os dados de exemplo).
6. **Deploy**. O build roda `prisma generate && prisma migrate deploy && next build`.

Notas:
- Conexões serverless: o app usa a URL *pooled* (`DATABASE_URL`) para não
  esgotar conexões; as migrations usam `DIRECT_URL`.
- Se preferir não rodar migrations no build, remova `prisma migrate deploy` do
  `netlify.toml` e aplique manualmente com `npm run db:deploy`.

## Deploy (Vercel)

Alternativa ao Netlify: as mesmas variáveis (`DATABASE_URL`, `DIRECT_URL`,
`AUTH_SECRET`, `AUTH_TRUST_HOST`) em Settings → Environment Variables. A Vercel
não roda migrations automaticamente — rode `npm run db:deploy` uma vez contra o
banco de produção.

## Estrutura

```
app/(auth)/login        login e registro (Auth.js)
app/(app)/habits        lista e CRUD de hábitos
app/(app)/habits/[id]   heatmap individual + estatísticas
app/(app)/dashboard     heatmap agregado de todos os hábitos
app/(app)/calendar      calendário de eventos/compromissos (mês)
app/api/auth/[...nextauth]  handler do Auth.js
components/heatmap      HabitHeatmap, HeatmapCell, HeatmapLegend, LogModal
components/habits       HabitForm, HabitCard, HabitStats, MonthlyChart
components/calendar     MonthCalendar, CalendarCell, EventModal, MonthNav
auth.ts / auth.config.ts    Auth.js (credenciais + config edge)
middleware.ts           protege as rotas do app
lib/db.ts               cliente Prisma (singleton)
lib/dates.ts            helpers de data (dia local, semana, range 12 meses)
lib/heatmap.ts          intensidade e agrupamento por semana
lib/calendar.ts         expansão de recorrência e grade do mês
lib/stats.ts            streaks, taxa de conclusão, série mensal
lib/aggregate.ts        agregação de vários hábitos (dashboard)
lib/schemas.ts          schemas Zod
prisma/schema.prisma    modelo de dados
prisma/seed.ts          seed de exemplo
```

O seed cria o usuário `demo@habitos.dev` / `demo12345` e 3 hábitos (Ler,
Beber água, Meditar) com ~400 dias de logs variados, além de 3 eventos de
exemplo no calendário (avulso, semanal e mensal).

## Funcionalidades

- **CRUD de hábitos** (criar, editar, arquivar/reativar, excluir).
- **Registro diário** (booleano ou valor com meta; nota opcional).
- **Heatmap** estilo GitHub por hábito e **agregado** (todos os hábitos), com
  tooltip, legenda de intensidade, destaque do dia atual e clique para editar.
- **Estatísticas**: streak atual, maior streak, taxa de conclusão, dias ativos e
  gráfico de conclusão por mês (Recharts, carregado sob demanda).
- **Calendário** (`/calendar`): eventos/compromissos livres (independentes dos
  hábitos), com **visões de mês e semana** (alternáveis), criação/edição por
  modal e recorrência (nenhuma, diária, semanal, mensal) com término opcional.
  Hora opcional (minutos desde a meia-noite, sem bugs de fuso). Sem lembretes.
  Editar/excluir afeta toda a série.
- **Mobile-first**: heatmap com rolagem horizontal e grids responsivos.
- **Acessibilidade**: `aria-label` por dia (data + valor/meta), `aria-current`
  no dia atual, foco visível e contraste adequado nos níveis de cor.

## Performance

O heatmap renderiza 365 dias em uma única grade de `<div>`s; há um teste que
verifica o render em < 100 ms (requisito não-funcional). O gráfico Recharts é
carregado via `next/dynamic` (code-split) para não inflar o bundle inicial.

## Autenticação

Auth.js (NextAuth v5) com provider **credentials** (senha via bcrypt). As rotas
`/habits`, `/dashboard` e `/calendar` são protegidas pelo `middleware.ts`; sem
sessão, redireciona para `/login`. Registro e login também disponíveis na própria
tela de login. Todas as queries filtram por `userId` (isolamento por usuário).

Para produção, defina um `AUTH_SECRET` forte (ver `.env.example`).

## Datas

Todas as datas são tratadas como **dia local** (chave `yyyy-MM-dd`), nunca UTC
puro, para evitar bug de virada de dia. Ver `lib/dates.ts`.

## Roadmap

- [x] Etapa 0 — Setup Next.js + TS + Tailwind + Prisma + SQLite, lint, estrutura
- [x] Etapa 1 — Schema Prisma + seed com dados de exemplo realistas
- [x] Etapa 2 — CRUD de hábitos (UI + Server Actions)
- [x] Etapa 3 — Registro diário (marcar/editar log de um dia)
- [x] Etapa 4 — Componente HabitHeatmap (SVG/divs) + tooltip + legenda
- [x] Etapa 5 — Página individual do hábito (heatmap + estatísticas de streak)
- [x] Etapa 6 — Dashboard agregado (todos os hábitos)
- [x] Etapa 7 — Autenticação (Auth.js) + isolamento por usuário
- [x] Etapa 8 — Responsividade, acessibilidade, testes, README
- [x] Etapa 9 — Calendário de eventos com recorrência (visão de mês)

## Testes

```bash
npm run test        # Vitest (unit + integração contra o SQLite local)
```

Cobrem: schemas Zod, datas (dia local), intensidade e grade do heatmap,
estatísticas (streaks/taxa), agregação do dashboard, upsert de log (integração
real no banco) e render/acessibilidade/performance do heatmap. Também cobrem o
calendário: expansão de recorrência e grade do mês (`lib/calendar.test.ts`),
`CalendarCell`/`EventModal` (componentes) e ações de evento (integração no banco).

## Migrar para Postgres

1. Troque em `prisma/schema.prisma`: `provider = "postgresql"` no `datasource`.
2. Ajuste `DATABASE_URL` para o Postgres.
3. SQLite não tem `enum`; se quiser, converta `targetFrequency`/string de volta
   para `enum` no Postgres.
4. `npx prisma migrate dev`.
