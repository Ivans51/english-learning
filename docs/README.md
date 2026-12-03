# English Learning Platform

Monorepo: pnpm workspaces + Turborepo.

## Workspaces

- `apps/web` — React + Vite + TypeScript
- `apps/api` — Hono + Drizzle (Vercel serverless)
- `packages/shared` — Zod schemas shared by web & api

## Getting started

```bash
pnpm install
pnpm dev
```

## Environment

Copy `.env.example` in each app to `.env` and fill in values (Neon, Clerk, etc.).

## Spec

Specs live in `specs/` (one `PER-<n>-*.md` per feature). Start with
`specs/PER-96-start-project.md`; see `specs/PER-108-ai-providers.md` for the
AI providers feature and the removal of the daily AI quota.
