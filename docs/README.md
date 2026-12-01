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

See `specs/PER-96-start-project.md`.
