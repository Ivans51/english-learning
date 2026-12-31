# English Learning Platform — Docs

Monorepo: pnpm workspaces + Turborepo. See the repository root `README.md` for
setup, scripts and the API endpoint reference.

## Workspaces

- `apps/web` — React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + shadcn/ui
- `apps/api` — Hono + Drizzle (Vercel serverless)
- `packages/shared` — Zod schemas shared by web & api

## Architecture docs

- `docs/architecture.md` — architecture, data model, endpoints, AI, frontend
- `docs/TECH_STACK.md` — dependency versions
- `docs/diagrams/` and `docs/*-diagram.html` — HTML diagram artifacts

## Specs

Specs live in `docs/specs/` (one `PER-<n>-*.md` per feature). Start with
`docs/specs/PER-96-start-project.md`; see
`docs/specs/PER-108-ai-providers.md` for the AI providers feature and the
removal of the daily AI quota.

## Tests

Run `pnpm test` from the repository root (Vitest suites in `apps/api` and
`packages/shared`). The API auth route tests expect Clerk to be configured;
DB-backed API suites skip when `DATABASE_URL` is unset.
