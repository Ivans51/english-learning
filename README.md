# English Learning Platform

English-learning web platform built as a pnpm + Turborepo monorepo.

## Workspaces

- `apps/web` — React 19 + Vite 6 + TypeScript + Clerk + TanStack Query + React Hook Form + Zod
- `apps/api` — Hono + Clerk JWT + Zod validation + Drizzle ORM + Neon PostgreSQL + Neon Object Storage
- `packages/shared` — Shared Zod schemas consumed by both apps

## Stack

| Concern  | Choice                                                                                                                                                           |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend | React 19, Vite 6, TypeScript, Tailwind, shadcn-style components, TanStack Query, React Hook Form + Zod                                                           |
| Auth     | Clerk (`@clerk/react` on web, `@hono/clerk-auth` on API, JWT verification server-side)                                                                           |
| Backend  | Hono, `@hono/clerk-auth`, `@hono/zod-validator`, Drizzle ORM, `@neondatabase/serverless` (Neon PostgreSQL), `@neondatabase/object-storage` (Neon Object Storage) |
| DB       | Neon PostgreSQL (Drizzle migrations via `drizzle-kit`)                                                                                                           |
| Media    | Neon Object Storage; only URLs stored in Postgres                                                                                                                |
| Tooling  | pnpm workspaces, Turborepo, Makefile, Biome, TypeScript                                                                                                          |

## Getting started

```bash
# 1. Install dependencies
make install        # or: pnpm install

# 2. Copy environment files and fill in real values
cp apps/web/.env.example apps/web/.env
cp apps/api/.env.example apps/api/.env

# 3. Start everything (API on :3000, web dev server on :5173)
make dev            # or: pnpm dev

# 4. Quality checks
make check          # Biome + tsc for all workspaces
make lint           # Biome lint
make format         # Biome format (write)
make typecheck      # tsc for all workspaces
make build          # turbo build

# 5. Database migrations (after configuring DATABASE_URL)
make db-generate
make db-migrate
```

### Environment variables

**apps/api/.env** (see `apps/api/.env.example`):

- `PORT` — API port (default `3000`)
- `CLERK_SECRET_KEY` / `CLERK_PUBLISHABLE_KEY` — Clerk credentials
- `DATABASE_URL` — Neon PostgreSQL connection string (PostgreSQL + Neon serverless driver)
- `NEON_OBJECT_STORAGE_BUCKET`, `NEON_OBJECT_STORAGE_ACCESS_KEY_ID`, `NEON_OBJECT_STORAGE_SECRET_ACCESS_KEY` — Neon Object Storage credentials
- `CORS_ORIGIN` — Web origin allowed by the API (default `http://localhost:5173`)
- `MISTRAL_API_KEY` — Mistral key for AI explanations. Optional: without it the API boots and cached content still works, but explain endpoints answer `503 AI_NOT_CONFIGURED`
- `AI_DAILY_LIMIT` — max new AI generations per user per day (default `10`)
- `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` — per-IP rate limit window and cap (default `60000` / `60`; set `RATE_LIMIT_MAX=0` to disable)

**apps/web/.env** (see `apps/web/.env.example`):

- `VITE_CLERK_PUBLISHABLE_KEY` — Clerk publishable key
- `VITE_API_URL` — Backend base URL (default `http://localhost:3000`)

## Observability (PER-103)

Free-tier tooling only; every piece is optional and gated on env vars, so the
app boots with zero config.

- **Sentry** (free Developer plan): set `SENTRY_DSN` (API) and
  `VITE_SENTRY_DSN` (web). Unhandled errors, React render crashes and Mistral
  JSON/schema failures are captured with file/line and emailed; 4xx/expected
  `HttpError`s are dropped to protect the 5k-error monthly quota.
  `SENTRY_TRACES_SAMPLE_RATE` defaults to `0`.
- **Uptime**: `GET /api/health` runs `SELECT 1` against Neon and returns
  `{ status, db }` (`connected` / `not_configured` / `disconnected` → 503).
  Point a free UptimeRobot monitor at it (expect HTTP 200 + keyword
  `connected`) for downtime alerts.
- **Mistral cost/quota**: `ai_usage_logs` records `userId, action, model,
  tokensUsed` per generation. Query Neon directly, e.g.
  `SELECT date_trunc('day', created_at) AS day, action, model, count(*) AS
  generations, sum(tokens_used) AS tokens FROM ai_usage_logs GROUP BY 1,2,3
  ORDER BY 1 DESC;`
- **Vercel Web Analytics** (free Hobby): mounted in the web bundle; records
  page views automatically on the deployed Vercel URL.

## Scripts

| Command                                | Description                                                  |
| -------------------------------------- | ------------------------------------------------------------ |
| `pnpm install`                         | Install workspace dependencies                               |
| `pnpm dev`                             | Run web + api dev servers via Turborepo                      |
| `pnpm build`                           | Build all workspaces                                         |
| `pnpm lint`                            | Lint all workspaces                                          |
| `pnpm typecheck`                       | Typecheck all workspaces                                     |
| `make db-generate` / `make db-migrate` | Drizzle migration workflow                                   |
| `make db-seed`                         | Seed categories, words and topics (idempotent)               |
| `make smoke`                           | Run the API service-layer smoke check (needs `DATABASE_URL`) |

## API endpoints

All paths are relative to `/api`. Everything except `/health` requires a Clerk JWT.

| Method | Path                  | Body                                 | Description                                                       |
| ------ | --------------------- | ------------------------------------ | ----------------------------------------------------------------- |
| GET    | `/health`             | –                                    | Health check, returns `{ status, db }`                            |
| GET    | `/lessons`            | –                                    | List lessons                                                      |
| GET    | `/lessons/:id`        | –                                    | Lesson + audio URL                                                |
| POST   | `/progress`           | `submitAnswerSchema`                 | Submit answer, return next lesson                                 |
| GET    | `/profile`            | –                                    | Profile: `clerkUserId`, `streak`, level, daily goal               |
| PATCH  | `/profile`            | `updateProfileSchema`                | Update display name, English level, daily goal                    |
| GET    | `/categories`         | –                                    | Word categories (Verbos frasales, Viajes…)                        |
| GET    | `/words?category=&q=` | –                                    | Words (global + yours), filtered by category slug and search      |
| POST   | `/words`              | `createWordSchema`                   | Register a word for the signed-in user                            |
| POST   | `/words/:id/explain`  | –                                    | AI explanation, cache-first (Neon before Mistral)                 |
| GET    | `/topics`             | –                                    | Topic titles only — no explanation generated                      |
| GET    | `/topics/:slug`       | –                                    | Topic + explanation, generated and cached on first call           |
| POST   | `/media`              | multipart: `file` (+ optional `key`) | Upload audio/image to Neon Object Storage, returns `{ key, url }` |

Errors always come back as `{ error, code }`. AI failures are `AI_NOT_CONFIGURED` (503, no key), `AI_QUOTA_EXCEEDED` (429) or `AI_FAILED` (502); a failed generation is never cached.

Only media URLs are stored in Postgres (e.g. `lessons.audio_url`).

## Project layout

```
english-learning/
├── apps/
│   ├── web/                # React + Vite frontend
│   │   └── src/features/   # one folder per domain: .api.ts, hooks/, components/
│   └── api/                # Hono + Drizzle backend
│       └── src/
│           ├── index.ts    # composition only: middleware, error contract, mounts
│           ├── config/     # env.ts (Zod-validated env)
│           ├── db/         # schema.ts, index.ts (getDb), seed.ts
│           ├── lib/        # adapters: errors, mistral, storage, validate
│           ├── middlewares/ # auth (requireAuth, withUser), rate-limit
│           └── modules/    # health, lessons, progress, media, users,
│                           # categories, words, topics, ai
├── packages/
│   └── shared/             # Zod schemas + inferred types (both sides)
├── docs/specs/
├── Makefile
├── turbo.json
└── pnpm-workspace.yaml
```

## Deployment

- Web: Vercel static build (`pnpm --filter @english-learning/web build`), output `apps/web/dist`.
- API: Vercel serverless (Hono + `@hono/node-server`), build via `apps/api`.
