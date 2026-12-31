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
- `MISTRAL_API_KEY` — Mistral key for AI explanations. Optional: without it the API boots and cached content still works, but explain endpoints answer `503 AI_NOT_CONFIGURED`
- `AI_PROVIDER_ENCRYPTION_KEY` — encrypts user AI provider API keys at rest (AES-256-GCM). Required to save a provider; generate with `openssl rand -hex 32`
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
  `{ status, db }`: `{ status: "ok", db: "connected" }`,
  `{ status: "ok", db: "not_configured" }` without `DATABASE_URL`, or 503
  `{ status: "error", db: "disconnected" }` when the query fails.
  Point a free UptimeRobot monitor at it (expect HTTP 200 + keyword
  `connected`) for downtime alerts.
- **Mistral cost**: `ai_usage_logs` records `userId, action, model,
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
provider is used for every AI generation (word/topic explanations, practice
chat); with none configured, the server falls back to its
own `MISTRAL_API_KEY`.

- Keys are stored server-side in Neon, **encrypted at rest** with AES-256-GCM
  (`AI_PROVIDER_ENCRYPTION_KEY`), and **never** returned to the client (the API
  only exposes `hasApiKey`). Without the encryption key configured, adding a
  provider returns `503 ENCRYPTION_NOT_CONFIGURED`.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f6425e3bb48ef077f857e36613b7606201f15d349dd9d8571ca0183977a2184a -->

- Public HTTPS endpoints that speak the OpenAI Chat Completions API work (OpenAI,
  OpenRouter, Groq, and others). Plaintext HTTP is rejected for non-private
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
- The per-user daily AI quota (`AI_DAILY_LIMIT` / `AI_CHAT_DAILY_LIMIT`) has
  been removed. AI routes enforce the configured short-window cap per IP and
  per authenticated Clerk account.

## Scripts

| Command                                | Description                                                  |
| -------------------------------------- | ------------------------------------------------------------ |
| `pnpm install`                         | Install workspace dependencies                               |
| `pnpm dev`                             | Run web + api dev servers via Turborepo                      |
| `pnpm build`                           | Build all workspaces                                         |
| `pnpm lint`                            | Lint all workspaces                                          |
| `pnpm typecheck`                       | Typecheck all workspaces                                     |
| `pnpm test`                            | Run Vitest suites (`shared` and `api`)                       |
| `make db-generate` / `make db-migrate` | Drizzle migration workflow                                   |
| `make db-seed`                         | Seed categories, words and topics (idempotent)               |
| `make smoke`                           | Run the API service-layer smoke check (needs `DATABASE_URL`) |

`pnpm test` runs the shared Zod schema suite and the API Vitest suite. The API
auth route tests expect a configured Clerk environment; the DB-backed suites
skip when `DATABASE_URL` is unset.

## API endpoints

All paths are relative to `/api`. Everything except `/health` requires a Clerk JWT.

| Method | Path                             | Body                                    | Description                                                                                                                              |
| ------ | -------------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/health`                        | –                                       | Health check, returns `{ status, db }`                                                                                                   |
| GET    | `/profile`                       | –                                       | Profile: `clerkUserId`, `streak`, level, daily goal                                                                                      |
| PATCH  | `/profile`                       | `updateProfileSchema`                   | Update display name, English level, daily goal                                                                                           |
| GET    | `/categories`                    | –                                       | Word categories with word counts                                                                                                         |
| GET    | `/words`                         | –                                       | Visible words (global + own), filtered/ordered/paginated server-side via optional `category`, `q`, `scope`, `hideMastered`, `page`, `limit` query params |
| POST   | `/words`                         | `createWordSchema`                      | Register a personal word                                                                                                                 |
| PATCH  | `/words/:id`                     | `updateWordSchema`                      | Edit an owned personal word                                                                                                              |
| DELETE | `/words/:id`                     | –                                       | Delete an owned personal word                                                                                                            |
| POST   | `/words/complete`                | `completeWordRequestSchema`             | AI-complete translation/phonetic for a new word (rate-limited)                                                                           |
| POST   | `/words/:id/explain`             | –                                       | AI explanation, cache-first per user (Neon before model)                                                                                 |
| POST   | `/words/:id/check`               | `progressCheckSchema`                   | Legacy Phase A: record a local challenge result                                                                                          |
| POST   | `/words/:id/progress`            | `progressSetSchema`                     | Legacy Phase A: replace persisted check set                                                                                              |
| POST   | `/words/:id/practice-sentence`   | –                                       | Legacy Phase B: random example sentence (AI)                                                                                             |
| POST   | `/words/:id/practice-chat`       | `practiceChatRequestSchema`             | Legacy Phase B: validate a student sentence (AI)                                                                                         |
| GET    | `/topics`                        | –                                       | Topic titles only — no explanation generated                                                                                             |
| POST   | `/topics/generate`               | `generateTopicSchema`                   | Create a personal topic draft with AI (explanation generated lazily)                                                                     |
| GET    | `/topics/:slug`                  | –                                       | Topic + explanation, generated and cached per user on first call                                                                         |
| DELETE | `/topics/:slug`                  | –                                       | Delete an owned personal topic                                                                                                           |
| POST   | `/translate`                     | `translateRequestSchema`                | AI translation between English and Spanish (auto-detect supported)                                                                       |
| GET    | `/study/random`                  | –                                       | Random visible words for a study session (`category`, `level`, `excludeIds`, `limit`)                                                    |
| POST   | `/study/:wordId/pack`            | –                                       | AI study pack for the word (in-memory cache per process)                                                                                 |
| POST   | `/study/:wordId/evaluate`        | `evaluateExerciseSchema`                | AI evaluation for definition/translation/dictation tabs                                                                                  |
| POST   | `/study/:wordId/evaluate-speech` | multipart: `audio` + `expectedSentence` | Whisper transcription + AI evaluation for speaking                                                                                       |
| POST   | `/study/:wordId/status`          | `setStudyStatusSchema`                  | Manual mastered ⇄ new toggle                                                                                                             |
| POST   | `/study/:wordId/complete`        | `completeStudySchema`                   | Complete a study session (average >= 60 enforced server-side)                                                                            |
| POST   | `/practice/tts`                  | `ttsRequestSchema`                      | Text → audio bytes (Cloudflare Deepgram Aura 2)                                                                                          |
| POST   | `/practice/check-writing`        | `checkWritingRequestSchema`             | Legacy Phase A: local sentence comparison (no AI)                                                                                        |
| POST   | `/practice/check-meaning`        | `checkMeaningRequestSchema`             | Legacy Phase A: AI-graded meaning answer                                                                                                 |
| POST   | `/practice/check-speech`         | multipart: `audio` + `expectedText`     | Legacy Phase A: Whisper transcript + local comparison                                                                                    |
| POST   | `/chat`                          | `chatRequestSchema`                     | Free-form tutor chat (SSE events: `delta`/`correction`/`done`/`error`)                                                                   |
| POST   | `/chat/random-topic`             | `randomTopicRequestSchema`              | AI-picked conversation starter                                                                                                           |
| POST   | `/media`                         | multipart: `file` (+ optional `key`)    | Storage stub: validate and return `{ key, url }` (no bytes uploaded)                                                                     |
| GET    | `/providers`                     | –                                       | List the user's AI providers (API key never returned)                                                                                    |
| POST   | `/providers`                     | `createAiProviderSchema`                | Add an OpenAI-compatible provider (first becomes active)                                                                                 |
| PATCH  | `/providers/:id`                 | `updateAiProviderSchema`                | Update name, base URL, API key or model                                                                                                  |
| POST   | `/providers/:id/activate`        | –                                       | Make this the active provider for AI calls                                                                                               |
| DELETE | `/providers/:id`                 | –                                       | Remove a provider                                                                                                                        |

Errors always come back as `{ error, code }`. AI failures are `AI_NOT_CONFIGURED` (503, no key) or `AI_FAILED` (502); a failed generation is never cached.

Legacy Phase A/B word and practice endpoints remain mounted and keep their
existing behavior; no removal/compatibility decision has been made.

Only media URLs are stored in Postgres (e.g. `words.audio_url`). The current
`/media` implementation is a stub: it validates configuration/type/size and
returns a constructed URL, but does not upload bytes to object storage.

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
│           ├── lib/        # adapters: cloudflare, errors, level, mistral, storage, validate
│           ├── middlewares/ # auth (requireAuth, withUser), rate-limit
│           └── modules/    # health, media, users, categories, chat, words,
│                           # topics, practice, providers, translate, study, ai
│               └── ai/     # ai.service.ts, ai.prompts.ts, ai.schemas.ts, ai.usage.ts
├── packages/
│   └── shared/             # Zod schemas + inferred types (both sides)
├── docs/specs/
├── Makefile
├── turbo.json
└── pnpm-workspace.yaml
```

## Deployment

- Web: Vercel static build (`pnpm --filter @english-learning/web build`), output `apps/web/dist`.
- API: Vercel serverless (Hono), build via `apps/api`. Keep Vercel's System
  Environment Variables exposed so the limiter can recognize deployed Vercel
  Functions and use their `X-Vercel-Forwarded-For` address.
- The direct Node server uses the socket peer's address. If started behind
  another proxy, callers share the proxy's IP bucket. Without a trusted address,
  requests share an unknown-address bucket.
