# AGENTS.md

Projeto: Heatmap de Hábitos (Next.js App Router + TS + Tailwind + Prisma/SQLite).

## Comandos de verificação

Antes de considerar uma mudança concluída, rode:

```bash
npx tsc --noEmit     # typecheck
npx next lint        # lint
npx vitest run       # testes
npx next build       # build (garante rotas válidas)
```

## Banco de dados

- `npx prisma db push` aplica o schema no SQLite local (`prisma/dev.db`).
- `npx prisma generate` regenera o client após mudar o schema.
- `npm run db:seed` popula dados de exemplo.

## Convenções

- **Datas como dia local** (`yyyy-MM-dd`), nunca UTC puro (ver `lib/dates.ts`).
- TypeScript estrito; validação de entrada com **Zod**.
- Preferir **Server Components e Server Actions**; Route Handlers só quando fizer sentido.
- Imports absolutos via alias `@/*`.
- Dados isolados por `userId` em todas as queries.
