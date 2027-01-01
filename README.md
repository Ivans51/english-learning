# English Learning Platform

English-learning web platform built as a pnpm + Turborepo monorepo.

## Workspaces

- `apps/web` — React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + shadcn/ui + Clerk + TanStack Query + React Hook Form + Zod
- `apps/api` — Hono + Clerk JWT + Zod validation + Drizzle ORM + Neon PostgreSQL (Neon Object Storage adapter is currently a stub)
- `packages/shared` — Shared Zod schemas consumed by both apps

## Stack

| Concern  | Choice                                                                                                                                 |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend | React 19, Vite 8, TypeScript, Tailwind CSS v4, shadcn/ui components, TanStack Query, React Hook Form + Zod                             |
| Auth     | Clerk (`@clerk/react` on web, `@hono/clerk-auth` on API, JWT verification server-side)                                                 |
| Backend  | Hono, `@hono/clerk-auth`, `@hono/zod-validator`, Drizzle ORM, `@neondatabase/serverless` (Neon PostgreSQL), Neon Object Storage (stub) |
| DB       | Neon PostgreSQL (Drizzle migrations via `drizzle-kit`)                                                                                 |
| Media    | Neon Object Storage (configured but upload is a stub); only URLs stored in Postgres                                                    |
| Tooling  | pnpm workspaces, Turborepo, Makefile, Biome, TypeScript                                                                                |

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
- `AI_PROVIDER_ENCRYPTION_KEY` — encrypts user AI provider API keys at rest (AES-256-GCM). Required to save a provider; generate with `openssl rand -hex 32`. There is no built-in AI provider key: AI routes return `412 NO_AI_PROVIDER` until a user saves and activates a provider in Profile.
- `CLOUDFLARE_ACCOUNT_ID` / `CLOUDFLARE_API_TOKEN` — Cloudflare Workers AI credentials for text-to-speech (`POST /api/practice/tts`, Deepgram Aura 2). Optional; without them TTS returns `503 CLOUDFLARE_NOT_CONFIGURED`.
- `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` — per-IP rate limit window and cap (default `60000` / `60`; set `RATE_LIMIT_MAX=0` to disable)

**apps/web/.env** (see `apps/web/.env.example`):

- `VITE_CLERK_PUBLISHABLE_KEY` — Clerk publishable key
- `VITE_API_URL` — Backend base URL (default `http://localhost:3000`)

## Observability (PER-103)

Free-tier tooling only; every piece is optional and gated on env vars, so the
app boots with zero config.

- **Sentry** (free Developer plan): set `SENTRY_DSN` (API) and
  `VITE_SENTRY_DSN` (web). Unhandled errors, React render crashes and AI
  JSON/schema failures are captured with file/line and emailed; 4xx/expected
  `HttpError`s are dropped to protect the 5k-error monthly quota.
  `SENTRY_TRACES_SAMPLE_RATE` defaults to `0`.
- **Uptime**: `GET /api/health` runs `SELECT 1` against Neon and returns
  `{ status, db }`: `{ status: "ok", db: "connected" }`,
  `{ status: "ok", db: "not_configured" }` without `DATABASE_URL`, or 503
  `{ status: "error", db: "disconnected" }` when the query fails.
  Point a free UptimeRobot monitor at it (expect HTTP 200 + keyword
  `connected`) for downtime alerts.
- **AI usage**: `ai_usage_logs` records `userId, action, model,
  tokensUsed` per generation (observability only — the daily quota was removed
  in PER-108). Query Neon directly, e.g.
  `SELECT date_trunc('day', created_at) AS day, action, model, count(*) AS
  generations, sum(tokens_used) AS tokens FROM ai_usage_logs GROUP BY 1,2,3
  ORDER BY 1 DESC;`
- **Vercel Web Analytics** (free Hobby): mounted in the web bundle; records
  page views automatically on the deployed Vercel URL.

## AI providers (PER-108)

Users can bring their own OpenAI-compatible model. On the **Profile** (settings)
page, the **AI providers** panel lets a user add one or more providers — name,
base URL, API key and model — and pick which one is **active**. The active
provider is used for every AI generation (text analysis, discovery cards and
study exercises). There is no built-in fallback and no `MISTRAL_API_KEY`: with
no active provider those routes return `412 NO_AI_PROVIDER`, and Analyze,
Discover and Study show a CTA linking to `/profile#providers`. TTS is separate
and uses Cloudflare Workers AI (see `CLOUDFLARE_*`), not the custom provider.

- Keys are stored server-side in Neon, **encrypted at rest** with AES-256-GCM
  (`AI_PROVIDER_ENCRYPTION_KEY`), and **never** returned to the client (the API
  only exposes `hasApiKey`). Without the encryption key configured, adding a
  provider returns `503 ENCRYPTION_NOT_CONFIGURED`.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f6425e3bb48ef077f857e36613b7606201f15d349dd9d8571ca0183977a2184a -->

- Public HTTPS endpoints that speak the OpenAI Chat Completions API work (OpenAI,
  Mistral, OpenRouter, Groq, and others). Plaintext HTTP is rejected for non-private
  origins because provider API keys are sent in the `Authorization` header. The
  base URL can include a path prefix such as `/v1`, but cannot include
  credentials, a query, or a fragment. Use the final URL for the provider; the
  API does not follow redirects.
- For private endpoints such as Ollama or LM Studio, set
  `AI_PROVIDER_PRIVATE_ORIGINS` on the API server to a comma-separated list of
  exact origins with literal IP addresses (for example,
  `http://127.0.0.1:11434`, with no trailing slash). Use that IP in the provider
  base URL, such as `http://127.0.0.1:11434/v1`. The address must be reachable
  from the API server. Approve only dedicated model servers: every signed-in
  user can configure a provider on an approved origin.

<!-- /coderabbit-ai-generated:v1 -->
- Per-user daily AI quotas were removed. AI routes enforce the configured
  short-window cap per IP and per authenticated Clerk account.

## Scripts

| Command                                | Description                                                  |
| -------------------------------------- | ------------------------------------------------------------ |
| `pnpm install`                         | Install workspace dependencies                               |
| `pnpm dev`                             | Run web + api dev servers via Turborepo                      |
| `pnpm build`                           | Build all workspaces                                         |
| `pnpm lint`                            | Lint all workspaces                                          |
| `pnpm typecheck`                       | Typecheck all workspaces                                     |
| `pnpm test`                            | Run Vitest suites (`shared`, `api` and `web`)                |
| `make db-generate` / `make db-migrate` | Drizzle migration workflow                                   |
| `make smoke`                           | Run the API service-layer smoke check (needs `DATABASE_URL`) |

`pnpm test` runs the shared Zod schema suite, the API Vitest suite and the web
Vitest suite. The API auth route tests expect a configured Clerk environment;
the DB-backed suites skip when `DATABASE_URL` is unset.

## API endpoints

All paths are relative to `/api`. Everything except `/health` requires a Clerk JWT.

| Method | Path                                  | Body                                 | Description                                                                              |
| ------ | ------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------- |
| GET    | `/health`                             | –                                    | Health check, returns `{ status, db }`                                                   |
| GET    | `/profile`                            | –                                    | Profile: `clerkUserId`, `streak`, level, daily review limit                              |
| PATCH  | `/profile`                            | `updateProfileSchema`                | Update display name, English level, daily review limit                                   |
| GET    | `/learning-items`                     | –                                    | User-owned Vault, filtered/paginated (`q`, `type`, `mastery`, `status`, `page`, `limit`) |
| GET    | `/learning-items/:id`                 | –                                    | One learning item with all contexts                                                      |
| POST   | `/learning-items`                     | `saveLearningItemSchema`             | Save/upsert an item from analyzer, discovery or manual entry                             |
| PATCH  | `/learning-items/:id`                 | `updateLearningItemSchema`           | Edit fields and type-specific metadata                                                   |
| POST   | `/learning-items/:id/archive`         | `setLearningItemArchivedSchema`      | Archive or restore an item                                                               |
| DELETE | `/learning-items/:id`                 | –                                    | Permanently delete an item                                                               |
| POST   | `/translate`                          | `analyzerRequestSchema`              | Analyze text and return translations + expressions (AI, rate-limited)                    |
| POST   | `/discovery/cards`                    | `discoveryRequestSchema`             | Five ephemeral discovery cards for a type and topic (AI, rate-limited)                   |
| GET    | `/study/queue`                        | –                                    | Due items capped by the user's daily review limit                                        |
| POST   | `/study/:itemId/exercise`             | – (optional `?refresh=1`)            | Reuse or generate one SRS exercise for a due item (AI, rate-limited)                     |
| POST   | `/study/exercises/:exerciseId/answer` | `studyAnswerRequestSchema`           | Deterministic grading, SRS update and review history                                     |
| POST   | `/practice/tts`                       | `ttsRequestSchema`                   | Text → audio bytes (Cloudflare Deepgram Aura 2, AI, rate-limited)                        |
| POST   | `/media`                              | multipart: `file` (+ optional `key`) | Storage stub: validate and return `{ key, url }` (no bytes uploaded)                     |
| GET    | `/providers`                          | –                                    | List the user's AI providers (API key never returned)                                    |
| POST   | `/providers`                          | `createAiProviderSchema`             | Add an OpenAI-compatible provider (first becomes active)                                 |
| PATCH  | `/providers/:id`                      | `updateAiProviderSchema`             | Update name, base URL, API key or model                                                  |
| POST   | `/providers/:id/activate`             | –                                    | Make this the active provider for AI calls                                               |
| POST   | `/providers/:id/test`                 | –                                    | Send a tiny test request through a saved provider (`{ ok: true }`)                       |
| DELETE | `/providers/:id`                      | –                                    | Remove a provider                                                                        |

Errors always come back as `{ error, code }`. AI failures are `NO_AI_PROVIDER` (412, no active provider) or `AI_FAILED` (502); a failed generation is never cached.

The only route under `/practice` is `/practice/tts`.

The current `/media` implementation is intentionally a stub (owner decision
M-3): it validates configuration/type/size and returns a constructed URL, but
does not upload bytes to object storage or store media in Postgres.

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
│           ├── lib/        # adapters: ai, cloudflare, errors, level, storage, validate
│           ├── middlewares/ # auth (requireAuth, withUser), rate-limit
│           └── modules/    # health, media, users, learning-items, practice,
│                           # providers, analyzer, discovery, study, ai
│               └── ai/     # ai.service.ts, ai.prompts.ts, ai.schemas.ts, ai.usage.ts
├── packages/
│   └── shared/             # Zod schemas + inferred types (both sides)
├── docs/
│   ├── architecture.md    # canonical architecture + Mermaid diagrams
│   └── specs/             # PER-XX design docs
├── Makefile
├── turbo.json
└── pnpm-workspace.yaml
```

## Deployment

Deployment is Vercel-only via the root `vercel.json` (web static service + API
serverless service). `apps/api` has no standalone `start` script: its `build`
is `tsc --noEmit` only and Vercel bundles the Hono app directly.

- Web: Vercel static build (`pnpm --filter @english-learning/web build`), output `apps/web/dist`.
- API: Vercel serverless (Hono), root `apps/api`. Keep Vercel's System
  Environment Variables exposed so the limiter can recognize deployed Vercel
  Functions and use their `X-Vercel-Forwarded-For` address.
- Local development uses `tsx watch src/dev.ts` (the Node dev server uses the
  socket peer's address). If run behind another proxy, callers share the
  proxy's IP bucket; without a trusted address, requests share an
  unknown-address bucket.
