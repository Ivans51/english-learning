# AGENTS.md

## Commands

- Install: `pnpm install` (pnpm 9.15.0; Node >=20). Do not use npm/yarn.
- Dev (all): `pnpm dev` / `make dev` — API on :3000, web on :5173.
- Dev single: `pnpm --filter @english-learning/web dev` or `.../api dev` (`make dev-web` / `make dev-api`).
- Build all: `pnpm build` / `make build` (Turborepo). Single: `pnpm --filter @english-learning/<pkg> build`.
- Typecheck: `pnpm typecheck` (turbo) or `make typecheck` (`pnpm -r typecheck`). Single: `pnpm --filter @english-learning/<pkg> typecheck`.
- Lint: `pnpm lint` (Biome, whole monorepo) or `make lint`. Single: `pnpm --filter @english-learning/<pkg> lint`.
- Test: `pnpm test` (turbo) or `pnpm -r test`. Single: `pnpm --filter @english-learning/<pkg> test`. Watch: `pnpm --filter @english-learning/<pkg> test:watch`.
- Format: `pnpm format` (Biome, whole monorepo) or per-package `format`. Check only: `pnpm format:check`.
- Check: `pnpm check` (Biome + `tsc --noEmit` for web/api/shared) or `make check`. Run this before pushing.
- DB: `pnpm db:generate` / `pnpm db:migrate` / `pnpm db:seed` (or `make db-generate` / `make db-migrate` / `make db-seed`); all three delegate to `@english-learning/api`.
- API smoke: `pnpm smoke` (or `make smoke`) — runs `apps/api/src/smoke.ts`, a script-level check of the API service layer against the seeded DB (creates and removes its own test user). Use it after touching `apps/api/src`.
- Clean: `make clean`.

### Tests

- Run all tests: `pnpm test` (Turbo / Vitest in `apps/web`, `apps/api` and `packages/shared`).
- Clean-environment caveat: the API auth route tests expect `401 UNAUTHORIZED`, but without `CLERK_SECRET_KEY` configured the API answers `503 NO_CLERK`, so those two tests fail in a clean checkout. DB-backed API suites skip when `DATABASE_URL` is unset. CI (`.github/workflows/check.yml`) currently runs only `pnpm check` and `pnpm build`.

### Before committing / pushing

- Run `pnpm check` and make sure it is green. CI runs the same command, so a red check fails the build.
- If it fails only on formatting/import order, auto-fix with `pnpm exec biome check --write .`, then re-run `pnpm check`.
- `noExplicitAny` (and similar `lint/suspicious` items) are **warnings**, not errors — they do not fail `pnpm check`.

## Architecture

- Monorepo: `apps/web` (React 19 + Vite 8 + Tailwind CSS v4 + shadcn/ui), `apps/api` (Hono), `packages/shared` (Zod schemas + inferred types).
- API route modules mounted under `/api`: `health`, `media`, `users`, `categories`, `chat`, `words`, `topics`, `practice`, `providers`, `translate`, `study`.
- The `practice` module exposes only `POST /api/practice/tts`; legacy Phase A/B word and practice endpoints and their unused services/prompts/schemas were removed. Media upload (`apps/api/src/lib/storage.ts`) is an intentional stub (owner decision M-3) that constructs URLs without uploading bytes.
- `packages/shared` is source-only: `main`/`types` point at `src/index.ts` and there is no build step. Edit it and consumers resolve the new source directly.
- `apps/api` build is `tsc` only with `noEmit: true`; it does not produce `dist/`. Dev runs via `tsx watch src/dev.ts`. Production is Vercel-only via root `vercel.json`; there is no standalone `start` script.
- Web build is `tsc --noEmit && vite build`; output `apps/web/dist`.
- `docs/architecture.md` is the canonical architecture reference; its Mermaid architecture and ERD diagrams replace the removed standalone HTML diagrams (owner decision M-6).
- The study pack cache (`packCache` in `apps/api/src/modules/study/study.service.ts`) is an accepted in-memory per-process cache (owner decision M-7). It is not shared across instances; each instance regenerates packs independently. Do not treat this as a bug or change the cache code without a new owner decision.

## Environment

- Copy `apps/web/.env.example` → `apps/web/.env` and `apps/api/.env.example` → `apps/api/.env`.
- API boots without `CLERK_SECRET_KEY`, `DATABASE_URL`, or storage creds; `/api/health` works, protected routes return 503/401. Good for partial local dev.
- `dotenv` is loaded only through `apps/api/src/db/index.ts`; ensure `.env` exists before DB access.
- Web uses Vite env (`VITE_*`); `VITE_API_URL` defaults to `http://localhost:3000`.

## Gotchas

- `db` is `null` when `DATABASE_URL` is unset (cast to non-null). Guard with `process.env.DATABASE_URL` before using it, matching existing routes.
- Clerk middleware is registered only when `CLERK_SECRET_KEY` is set.
- CORS origin defaults to `http://localhost:5173`.
- API errors are consistently `{ error, code }`.
- Neon Object Storage upload is currently a stub: `uploadMedia` validates configuration and constructs a public URL, but does not upload bytes. Do not assume real object-storage uploads.
- Shared uses Zod v4 (`zod@^4.6.7`), not v3.
- Web stack is Tailwind CSS v4 (`@tailwindcss/vite`) with shadcn/ui components in `apps/web/src/components/ui` (`components.json`, `shadcn` dev dependency); Vite is `^8.4.0`. Trust `package.json`.
- CI triggers on pushes to `delvelop` (note spelling) and `main` (`.github/workflows/check.yml`); verify the current checkout with `git branch`.
- `apps/api/src/modules/ai/ai.usage.ts` holds the shared generation+usage-logging wrappers (`generateWithUsage`, `generateForUser`); every successful AI generation records exactly one `ai_usage_logs` row on a best-effort basis.
- Drizzle migrations are additive only; schema in `apps/api/src/db/schema.ts`, output `apps/api/drizzle`.
- Linting/formatting is done with Biome (single `biome.json` at repo root); `pnpm check` must be green before pushing. The two legacy unused symbols were removed during the Biome migration.
