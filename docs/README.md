# English Learning Platform — Docs

Monorepo: pnpm workspaces + Turborepo. See the repository root `README.md` for
setup, scripts and the API endpoint reference.

## Workspaces

- `apps/web` — React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + shadcn/ui
- `apps/api` — Hono + Drizzle (Vercel serverless)
- `packages/shared` — Zod schemas shared by web & api

## Architecture docs

- `docs/architecture.md` — canonical architecture and data model (Mermaid
  architecture + ERD diagrams), endpoints, AI, frontend
- `docs/TECH_STACK.md` — dependency versions

The standalone HTML diagram files were removed; Mermaid blocks in
`docs/architecture.md` are the single source of truth for diagrams.

## Specs

Specs live in `docs/specs/` (one `PER-<n>-*.md` per feature). Start with
`docs/specs/PER-96-start-project.md`; see
`docs/specs/PER-108-ai-providers.md` for the AI providers feature and the
removal of the daily AI quota.

## Tests

Run `pnpm test` from the repository root (Vitest suites in `apps/web`,
`apps/api` and `packages/shared`). The API auth route tests expect Clerk to be configured;
DB-backed API suites skip when `DATABASE_URL` is unset.
