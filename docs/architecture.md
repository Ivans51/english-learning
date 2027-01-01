# English Learning Platform — Architecture & Technical Documentation

> **Status:** Current as of 2026-12-31
> **Audience:** Developers, reviewers, onboarding engineers
> **Scope:** End-to-end system architecture, data model, API design, AI integration, deployment

---

## 1. High-Level Architecture

```mermaid
flowchart LR
  subgraph Client["Client"]
    Web["Web app<br/>React 19 · Vite 8 · TanStack Query<br/>localhost:5173"]
    WebAnalytics["Vercel Web Analytics"]
    WebSentry["Sentry (web)"]
  end

  subgraph Vercel["Vercel"]
    API["API service<br/>Hono · Vercel Serverless<br/>/api/*"]
  end

  subgraph Auth["Auth"]
    Clerk["Clerk<br/>identity · sessions · JWTs"]
  end

  subgraph Data["Data"]
    DB[("Neon PostgreSQL<br/>Drizzle ORM + migrations")]
    Storage["Neon Object Storage<br/>intentional URL stub (M-3)"]
  end

  subgraph External["AI / Media services"]
    BYOK["User AI providers<br/>OpenAI-compatible (BYOK)"]
    Cloudflare["Cloudflare Workers AI<br/>TTS (Deepgram Aura 2)"]
  end

  Web -->|"HTTPS /api/*"| API
  Web -->|"sign-in + JWT"| Clerk
  Web -.-> WebAnalytics
  Web -.-> WebSentry
  API -->|"verify JWT"| Clerk
  API -->|"Drizzle / SQL"| DB
  API -.->|"returns constructed URL only"| Storage
  API -->|"active user provider"| BYOK
  API -->|"TTS"| Cloudflare
  API -.->|"5xx + unexpected errors"| WebSentry
```

### 1.1 Repository Structure (Turborepo Monorepo)

```
english-learning/
├── apps/
│   ├── web/                    # React 19 + Vite 8 + TypeScript
│   │   ├── src/
│   │   │   ├── features/       # analyzer, auth, discovery, practice, profile, study, vault
│   │   │   ├── pages/          # Route-level components
│   │   │   ├── components/     # Shared UI (shadcn/ui + Radix)
│   │   │   ├── hooks/          # Shared hooks (useSpeechAudio, use-mobile)
│   │   │   ├── lib/            # API client (apiFetch/apiJson/apiJsonBody), utilities
│   │   │   └── i18n/           # i18next setup (ES/EN)
│   │   └── components.json     # shadcn config
│   └── api/                    # Hono + TypeScript
│       ├── src/
│       │   ├── index.ts        # App composition (middleware, error contract, routes)
│       │   ├── config/env.ts   # Zod-validated environment (single source of truth)
│       │   ├── db/             # Drizzle schema, connection, seed
│       │   ├── lib/            # External service adapters (ai, Cloudflare, storage, errors, level)
│       │   ├── middlewares/    # Auth (requireAuth, withUser), rate-limit
│       │   ├── modules/        # health, media, users, learning-items, practice, providers, analyzer, discovery, study, ai
│       │   └── test/           # Vitest suites (routes, modules, auth, rate limits)
│       └── drizzle/            # SQL migrations (additive only)
├── packages/
│   └── shared/                 # Zod v4 schemas + inferred TypeScript types
│       └── src/schemas/        # analyzer, discovery, learning-items, level, linguistic, practice, provider, srs, study, user
├── docs/
│   ├── architecture.md         # Canonical architecture + Mermaid architecture/ERD diagrams
│   └── specs/                  # PER-XX design docs
├── turbo.json                  # Turborepo pipeline
├── pnpm-workspace.yaml         # Workspace config
├── biome.json                  # Lint/format (single config)
└── Makefile                    # Convenience targets
```

---

## 2. Technology Stack

| Layer                   | Technology                          | Version          | Purpose                                                                             |
| ----------------------- | ----------------------------------- | ---------------- | ----------------------------------------------------------------------------------- |
| **Package Manager**     | pnpm                                | 9.15.0           | Workspace management, fast installs                                                 |
| **Build Orchestration** | Turborepo                           | 2.11.14          | Parallel builds, caching                                                            |
| **Language**            | TypeScript                          | 5.9.3            | Type safety across stack                                                            |
| **Linting/Format**      | Biome                               | 2.6.9            | Fast lint + format (replaced ESLint/Prettier)                                       |
| **Frontend Framework**  | React                               | 19.3.1           | UI with concurrent features                                                         |
| **Build Tool (Web)**    | Vite                                | 8.4.0            | Dev server, production build                                                        |
| **Routing (Web)**       | React Router                        | 7.18.7           | Client-side routing                                                                 |
| **State/Data Fetching** | TanStack Query                      | 5.108.4          | Server state, caching, mutations                                                    |
| **Forms**               | React Hook Form + Zod               | 7.92.0 / 4.6.7   | Validation, type-safe forms                                                         |
| **UI Primitives**       | Radix UI + class-variance-authority | 1.8.1 / 0.7.1    | Accessible, unstyled components                                                     |
| **Styling**             | Tailwind CSS                        | 4.3.5            | Utility-first CSS (Vite plugin)                                                     |
| **Auth (Client)**       | @clerk/react                        | 6.19.7           | Clerk React SDK                                                                     |
| **Auth (Server)**       | @hono/clerk-auth                    | 3.1.1            | JWT verification middleware                                                         |
| **Backend Framework**   | Hono                                | 4.13.23          | Lightweight, fast web framework                                                     |
| **Validation (API)**    | @hono/zod-validator                 | 0.9.1            | Request validation with Zod                                                         |
| **Database**            | Neon PostgreSQL                     | —                | Serverless Postgres                                                                 |
| **ORM**                 | Drizzle ORM                         | 0.45.4           | Type-safe SQL, migrations                                                           |
| **DB Driver**           | @neondatabase/serverless            | 1.2.2            | Neon HTTP/WebSocket driver                                                          |
| **Object Storage**      | Neon Object Storage                 | —                | Configured adapter; upload is a stub                                                |
| **AI (BYOK)**           | OpenAI-compatible                   | —                | User-provided endpoints (OpenAI, Mistral, Groq, Ollama, etc.); no built-in fallback |
| **Encryption**          | Web Crypto API (AES-256-GCM)        | —                | Provider API keys at rest                                                           |
| **TTS**                 | Cloudflare Workers AI               | —                | Deepgram Aura 2 (text-to-speech)                                                    |
| **Tests**               | Vitest                              | 4.1.0            | Web helper + API route/cache/unit + shared Zod tests                                |
| **Observability**       | Sentry                              | 11.21.0          | Error tracking (free tier)                                                          |
| **Analytics**           | Vercel Web Analytics                | 2.0.1            | Page views (free Hobby)                                                             |
| **i18n**                | i18next + react-i18next             | 27.2.11 / 18.0.3 | Spanish/English translations                                                        |

---

## 3. Data Model

Schema source: `apps/api/src/db/schema.ts`; migrations in `apps/api/drizzle/`.

The Mermaid diagram below is the canonical ERD; the table list then summarizes
each table's purpose. Standalone HTML diagrams were removed (owner decision
M-6).

### 3.1 ERD

```mermaid
erDiagram
  users ||--o{ learning_items : owns
  users ||--o{ item_contexts : records
  users ||--o{ study_exercises : generates
  users ||--o{ item_reviews : reviews
  users ||--o{ ai_providers : configures
  users ||--o{ ai_usage_logs : generates

  learning_items ||--o{ item_contexts : has
  learning_items ||--o{ study_exercises : practiced_with
  learning_items ||--o{ item_reviews : scheduled_by

  users {
    uuid id PK
    text clerk_id UK
    text display_name
    text english_level
    text native_language
    int daily_review_limit
    int streak
    timestamp created_at
    timestamp updated_at
  }

  learning_items {
    uuid id PK
    uuid user_id FK
    text term
    text normalized_term
    text translation
    text phonetic
    text type
    jsonb metadata
    text source
    timestamp next_review_at
    int interval_days
    real ease_factor
    int mastery_level
    int lapse_count
    text last_review_result
    int times_reviewed
    timestamp archived_at
    timestamp created_at
    timestamp updated_at
  }

  item_contexts {
    uuid id PK
    uuid user_id FK
    uuid item_id FK
    text sentence
    text translation
    text target_surface
    text source
    timestamp created_at
  }

  study_exercises {
    uuid id PK
    uuid user_id FK
    uuid item_id FK
    text status
    text kind
    text format
    jsonb prompt
    jsonb answer_key
    jsonb result
    timestamp created_at
    timestamp expires_at
    timestamp answered_at
    bool is_correct
    text rating
  }

  item_reviews {
    uuid id PK
    uuid user_id FK
    uuid item_id FK
    uuid exercise_id FK
    text rating
    bool is_correct
    text exercise_kind
    int previous_interval_days
    int new_interval_days
    real previous_ease
    real new_ease
    int previous_mastery
    int new_mastery
    timestamp reviewed_at
  }

  ai_providers {
    uuid id PK
    uuid user_id FK
    text name
    text base_url
    text api_key "AES-256-GCM encrypted"
    text model
    bool is_active
    timestamp created_at
    timestamp updated_at
  }

  ai_usage_logs {
    uuid id PK
    uuid user_id FK
    text action
    text model
    int tokens_used
    timestamp created_at
  }
```

### 3.2 Tables

| Table             | Purpose / key fields                                                                                                                                                                                                                                            |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`           | Clerk profile mirror: `clerk_id`, `english_level`, `native_language`, `daily_review_limit` (5–20), `streak`                                                                                                                                                     |
| `learning_items`  | User-owned study items: `term`, `normalized_term`, `translation`, `phonetic`, `type`, `metadata`, `source`, SRS state (`next_review_at`, `interval_days`, `ease_factor`, `mastery_level`, `lapse_count`, `last_review_result`, `times_reviewed`), `archived_at` |
| `item_contexts`   | Contextual sentences captured from analyzer/discovery/manual entry, with optional translation and `target_surface`                                                                                                                                              |
| `study_exercises` | Pending/answered/superseded/expired exercises; public `prompt` stored separately from private `answer_key`, expiry (30 min) and idempotent graded `result`                                                                                                      |
| `item_reviews`    | Review history: rating, correctness, exercise kind, before/after SRS values and `reviewed_at` (drives daily review count)                                                                                                                                       |
| `ai_providers`    | User OpenAI-compatible endpoints: `base_url`, encrypted `api_key`, `model`, `is_active`                                                                                                                                                                         |
| `ai_usage_logs`   | Observability-only usage rows: `user_id`, `action`, `model`, `tokens_used`                                                                                                                                                                                      |

### 3.3 Key Design Decisions

| Decision                               | Rationale                                                                                    |
| -------------------------------------- | -------------------------------------------------------------------------------------------- |
| Learning items are strictly user-owned | Every query scopes by `user_id`; no shared global catalog or cross-user visibility           |
| Public prompt vs private answer key    | `study_exercises.prompt` is safe to send to the client; `answer_key` never leaves the server |
| Stored graded `result`                 | Enables idempotent answer replay without inserting extra SRS transitions or review rows      |
| `ai_providers.api_key` encrypted       | AES-256-GCM with `AI_PROVIDER_ENCRYPTION_KEY`; never returned to client                      |
| Single active provider per user        | `is_active` boolean, enforced at application level                                           |
| Additive-only Drizzle migrations       | No destructive schema changes; safe for production                                           |

---

## 4. API Architecture

### 4.1 Request Lifecycle

```
Request
  │
  ▼
┌────────────────────────────────────────────────────────────────┐
│ CORS (origin: env.CORS_ORIGIN)                                 │
│ Secure Headers                                                 │
│ Body Limit (12 MB for /api/*)                                  │
│ Rate Limit (per-IP: 60 req/min default; AI: 10 req/min)       │
│ Clerk JWT Verification (if CLERK_SECRET_KEY set)               │
└────────────────────────────────────────────────────────────────┘
  │
  ▼
┌────────────────────────────────────────────────────────────────┐
│ requireAuth Middleware                                         │
│   ├─ No CLERK_SECRET_KEY  → 503 NO_CLERK                       │
│   ├─ Missing/Invalid JWT  → 401 UNAUTHORIZED                   │
│   └─ Valid → sets c.var.user (UserRow from DB, creates if new) │
└────────────────────────────────────────────────────────────────┘
  │
  ▼
┌────────────────────────────────────────────────────────────────┐
│ Route Handler (module)                                         │
│   ├─ Zod validation (queryValidator / jsonValidator)           │
│   ├─ Service layer (business logic)                            │
│   ├─ Drizzle ORM (database)                                    │
│   └─ External services (User AI provider, Cloudflare, Neon Storage) │
└────────────────────────────────────────────────────────────────┘
  │
  ▼
┌────────────────────────────────────────────────────────────────┐
│ Global Error Handler (app.onError)                             │
│   ├─ HttpError → { error, code } with status                  │
│   ├─ 5xx → Sentry capture                                      │
│   └─ Unknown → 500 INTERNAL_ERROR                              │
└────────────────────────────────────────────────────────────────┘
  │
  ▼
Response: { error, code } | Data
```

### 4.2 Endpoint Map

All routes are mounted under `/api`. Every route except `GET /api/health` requires
a Clerk session (`requireAuth` + `withUser`).

| Method | Path                                      | Rate limit  | Description                                                                 |
| ------ | ----------------------------------------- | ----------- | --------------------------------------------------------------------------- |
| GET    | `/api/health`                             | General     | Health check + DB connectivity (public)                                     |
| GET    | `/api/profile`                            | General     | User profile (level, daily review limit, streak)                            |
| PATCH  | `/api/profile`                            | General     | Update profile                                                              |
| GET    | `/api/learning-items`                     | General     | User-owned Vault with filters and pagination                                |
| GET    | `/api/learning-items/:id`                 | General     | One learning item with contexts                                             |
| POST   | `/api/learning-items`                     | General     | Save/upsert an item from analyzer, discovery or manual entry                |
| PATCH  | `/api/learning-items/:id`                 | General     | Edit fields and type-specific metadata                                      |
| POST   | `/api/learning-items/:id/archive`         | General     | Archive or restore an item                                                  |
| DELETE | `/api/learning-items/:id`                 | General     | Permanently delete an item                                                  |
| POST   | `/api/translate`                          | AI (10/min) | Analyze text and return translations + expressions                          |
| POST   | `/api/discovery/cards`                    | AI (10/min) | Five short-lived discovery cards for a type and topic                       |
| GET    | `/api/study/queue`                        | General     | Due items capped by the daily review limit                                  |
| POST   | `/api/study/:itemId/exercise`             | AI (10/min) | Reuse or generate one study exercise (`?refresh=1` supersedes pending)      |
| POST   | `/api/study/exercises/:exerciseId/answer` | General     | Deterministic grading, atomic SRS update + review insert, idempotent replay |
| POST   | `/api/practice/tts`                       | AI (10/min) | Text → audio (Cloudflare Deepgram Aura 2)                                   |
| POST   | `/api/media`                              | General     | Storage stub: validate file and return constructed `{ key, url }`           |
| GET    | `/api/providers`                          | General     | List user's AI providers (key never returned)                               |
| POST   | `/api/providers`                          | General     | Add provider (first = active)                                               |
| PATCH  | `/api/providers/:id`                      | General     | Update provider                                                             |
| POST   | `/api/providers/:id/activate`             | General     | Set active provider                                                         |
| POST   | `/api/providers/:id/test`                 | General     | Send a tiny test request through a saved provider                           |
| DELETE | `/api/providers/:id`                      | General     | Remove provider                                                             |

The only route under `/api/practice` is `/api/practice/tts`.

### 4.3 Error Contract

**All errors:** `{ error: string, code: string }`

| Code                        | HTTP | Meaning                                   |
| --------------------------- | ---- | ----------------------------------------- |
| `UNAUTHORIZED`              | 401  | Missing/invalid Clerk JWT                 |
| `NO_CLERK`                  | 503  | `CLERK_SECRET_KEY` not configured         |
| `NO_DB`                     | 503  | `DATABASE_URL` not configured             |
| `NOT_FOUND`                 | 404  | Resource not found / not accessible       |
| `VALIDATION_ERROR`          | 400  | Zod request validation failed             |
| `ITEM_EXISTS`               | 409  | Duplicate learning item                   |
| `EXERCISE_EXPIRED`          | 409  | Exercise expired or superseded            |
| `RATE_LIMITED`              | 429  | Rate limit exceeded                       |
| `NO_AI_PROVIDER`            | 412  | No active AI provider for the user        |
| `ENCRYPTION_NOT_CONFIGURED` | 503  | `AI_PROVIDER_ENCRYPTION_KEY` missing      |
| `AI_FAILED`                 | 502  | Model error / schema validation failed    |
| `BODY_TOO_LARGE`            | 413  | Request body > 12 MB                      |
| `NO_STORAGE`                | 503  | Object storage credentials not configured |
| `INTERNAL_ERROR`            | 500  | Unexpected server error                   |

---

## 5. AI Integration Architecture

### 5.1 Provider-Only Design

```
┌────────────────────────────────────────────────────────────────────┐
│                      AI SERVICE LAYER                              │
├────────────────────────────────────────────────────────────────────┤
│                                                                    │
│  getActiveProviderConfig(userId)                                   │
│       │                                                            │
│       ├─► User has active provider? ──► Use user's OpenAI-compat  │
│       │       (baseUrl, apiKey, model)                             │
│       │                                                            │
│       └─► No provider? ──► Fail fast with 412 NO_AI_PROVIDER       │
│               (no built-in fallback, no MISTRAL_API_KEY)           │
│                                                                    │
├────────────────────────────────────────────────────────────────────┤
│  Complete JSON Mode (all structured generations)                   │
│  • response_format: { type: "json_object" }                       │
│  • Zod schema validation on every response                        │
│  • One repair retry on schema failure                             │
│  • Failures: never cached, logged to Sentry, return AI_FAILED     │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

### 5.2 AI Actions & Caching Strategy

| Action           | Endpoint                               | Cache / Reuse                                                       | Model                | Tokens Logged |
| ---------------- | -------------------------------------- | ------------------------------------------------------------------- | -------------------- | ------------- |
| Text Analysis    | `POST /api/translate`                  | ❌                                                                  | Active user provider | ✅            |
| Discovery Cards  | `POST /api/discovery/cards`            | ❌ (ephemeral cards)                                                | Active user provider | ✅            |
| Study Exercise   | `POST /api/study/:itemId/exercise`     | Active unexpired pending exercise reused; `refresh=1` supersedes it | Active user provider | ✅            |
| Study Answer     | `POST /api/study/exercises/:id/answer` | Deterministic grading; stored `result` replays answered requests    | —                    | ❌            |
| Speech Synthesis | `POST /api/practice/tts`               | ❌ (raw audio bytes)                                                | Cloudflare           | ❌            |

All successful generations attempt to record one usage row through
`apps/api/src/modules/ai/ai.usage.ts` (`generateWithUsage` / `generateForUser`).
The insert is best-effort: if it fails, the generation still succeeds and the
error is logged; it is reported to Sentry only when `SENTRY_DSN` is configured.

**Failed generations are never cached** (prevents poisoning). Study exercises
store public `prompt` and private `answer_key` separately with a 30-minute
expiry; answer keys are never included in public responses.

### 5.3 User-Provided Providers (BYOK)

- **Storage:** `ai_providers` table, `api_key` encrypted at rest (AES-256-GCM)
- **Key derivation:** 64-char hex, base64 32-byte, or passphrase → SHA-256 → 32 bytes
- **Client exposure:** Never returned; API only exposes `hasApiKey: boolean`
- **Activation:** Exactly one active per user (`is_active`); first added becomes active
- **Compatibility:** Any OpenAI Chat Completions compatible endpoint (OpenAI, Mistral, OpenRouter, Groq, Ollama, LM Studio, etc.)
- **Fallback:** None. Without an active provider, AI routes fail fast with `412 NO_AI_PROVIDER` and the UI links to `/profile#providers`; TTS uses Cloudflare Workers AI independently of user providers.

---

## 6. Authentication & Authorization

### 6.1 Clerk Integration

| Layer        | Component          | Responsibility                                                         |
| ------------ | ------------------ | ---------------------------------------------------------------------- |
| **Client**   | `@clerk/react`     | Sign-in/up UI, session management, `getToken()` for API calls          |
| **Server**   | `@hono/clerk-auth` | JWT verification middleware (`clerkMiddleware()`)                      |
| **Database** | `users` table      | Profile data Clerk doesn't have (level, native language, streak, goal) |

### 6.2 Auth Flow

```
User visits web app
       │
       ▼
ClerkProvider wraps app (VITE_CLERK_PUBLISHABLE_KEY)
       │
       ▼
useAuth() → isLoaded, isSignedIn
       │
       ├─ Not signed in → Redirect to /sign-in?redirect_url=...
       │
       └─ Signed in → AppLayout + Routes
              │
              ▼
API calls include Authorization: Bearer <JWT> (via getToken())
       │
       ▼
API: clerkMiddleware() verifies JWT
       │
       ▼
requireAuth middleware:
       │
       ├─ No CLERK_SECRET_KEY → 503 NO_CLERK
       ├─ Invalid JWT → 401 UNAUTHORIZED
       └─ Valid → upsert user in `users` table → c.var.user
```

### 6.3 Authorization Model

- **Learning items:** `learning_items.user_id` FK ensures strict owner-only isolation
- **Contexts:** `item_contexts.user_id` + `item_id` FK scoped per owner
- **Study:** `study_exercises` and `item_reviews` carry `user_id`; foreign or archived items answer `404`
- **Providers:** `ai_providers.user_id` FK + cascade delete

---

## 7. Frontend Architecture

### 7.1 Routes & Feature Structure

Routes in `apps/web/src/App.tsx`: `/` redirects to `/translate`; signed-in app
shell has `/translate`, `/words` (Vault), `/study`, `/discover`, `/profile`
(with `/topics` redirecting to `/discover`); auth routes are `/sign-in/*` and
`/sign-up/*`.

```
src/features/
├── analyzer/          # Analyze page API, helpers, hooks and result components
├── auth/              # Clerk helper hooks (useClerkAppearance)
├── discovery/         # Discover page API, helpers, hooks and card components
├── practice/          # practice.api.ts (fetchSpeech blob helper)
├── profile/           # ProfileForm, ProviderSettings, ProviderForm, hooks, profile/providers API
├── study/             # StudyPage pieces: queue header, exercise shells, choices, feedback, summary, helpers, API, hooks
└── vault/             # Vault API, helpers, hooks, item cards, detail sheet, forms and filters
```

Shared client helpers live in `apps/web/src/lib/api.ts`: `apiFetch` handles
tokens/errors, `apiJson` and `apiJsonBody` handle JSON requests; `fetchSpeech`
keeps its raw blob response.

### 7.2 Data Fetching (TanStack Query)

- **Queries:** `useVault`, `useStudyQueue`, `useProfile`, `useProviders`, analyzer/discovery hooks
- **Mutations:** Vault save/update/archive/delete, `useSubmitStudyAnswer`, `useUpdateProfile`, provider mutations, analyzer/discovery generation
- **Cache keys:** User-scoped keys such as `['study', 'queue', userId]` and `['vault', userId, ...filters]`
- **Invalidation:** After a graded answer, `["study", "queue", userId]` and `["vault", userId]` are invalidated; Vault edits invalidate Vault + study queue

### 7.3 Internationalization (i18next)

- **Languages:** Spanish (default) + English
- **Namespaces:** single `translation` namespace with `en`/`es` locale JSON

### 7.4 Key UI Flows

#### Analyze Page (`/translate`)

- Source/target language controls, auto-detect, text input and result card
  with listen (Cloudflare TTS), copy, and "Add to my words".
- Calls `POST /api/translate`.

#### Vault Page (`/words`)

- Search, type/mastery/status filters, pagination, add/edit/archive/delete.
- Item detail shows contexts, SRS state, type metadata and audio playback.
- Saving from Analyze or Discover lands in the user's Vault.

#### Study Page (`/study`)

- Queue header shows due count and `reviewedToday/dailyLimit` progress.
- One AI-generated exercise at a time (cloze, multiple choice or short answer)
  generated or reused via `POST /api/study/:itemId/exercise`; `?refresh=1`
  retries by superseding a pending exercise.
- Deterministic grading via `POST /api/study/exercises/:exerciseId/answer`;
  feedback shows correct answer, explanation, TTS and next review timing.
- Session summary, `NO_DUE` state with Analyze/Discover CTAs and
  `DAILY_LIMIT_REACHED` state.

#### Discover Page (`/discover`)

- Pick a linguistic type and topic, generate five ephemeral cards via
  `POST /api/discovery/cards`, and save chosen expressions to the Vault.

#### Profile Page (`/profile`)

- Edit display name, English level, daily review limit; manage encrypted AI
  providers (`ProviderSettings`/`ProviderForm`) and sign out.

---

## 8. Database & Migrations

### 8.1 Drizzle Configuration

```typescript
// drizzle.config.ts
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL! },
});
```

### 8.2 Migration Workflow

```bash
# 1. Edit schema.ts
# 2. Generate migration (additive only)
pnpm db:generate   # or: make db-generate

# 3. Review generated SQL in apps/api/drizzle/
# 4. Apply to database
pnpm db:migrate    # or: make db-migrate

# 5. Seed reference data (idempotent)
pnpm db:seed       # or: make db-seed
```

### 8.3 Seed Data

The clean-slate schema has no global catalog seed data: all learning content is
user-owned and created through Analyze, Discover or the Vault. Migrations live
in `apps/api/drizzle/`.

---

## 9. Media Handling (Neon Object Storage)

### 9.1 Upload Flow

```
Client: multipart/form-data (file + optional key)
       │
       ▼
POST /api/media (mediaRoutes)
       │
       ▼
storage.uploadMedia({ key, body, contentType }) → validates config, constructs public URL (does not upload bytes)
       │
       ▼
Returns { key, url }
```

### 9.2 Current Limitations

- **Intentional stub (owner decision M-3):** `uploadMedia` checks credentials and returns a constructed URL; it does not upload bytes, and no real upload is planned for now.
- `POST /api/media` returns 503 `NO_STORAGE` when storage credentials are absent.
- **URL format:** `${NEON_OBJECT_STORAGE_ENDPOINT ?? "https://<bucket>.objects.neon.storage"}/<url-encoded key>`.

---

## 10. Observability & Monitoring

### 10.1 Sentry (Free Developer Plan)

| Environment | DSN Variable      | Captures                                                  |
| ----------- | ----------------- | --------------------------------------------------------- |
| API         | `SENTRY_DSN`      | Unhandled errors, AI JSON/schema failures, 5xx HttpErrors |
| Web         | `VITE_SENTRY_DSN` | React render crashes, unhandled promise rejections        |

- **4xx / expected HttpErrors:** Dropped (protects 5k/month quota)
- **Traces sample rate:** `SENTRY_TRACES_SAMPLE_RATE` (default 0)
- **Environments:** `development` / `production` via `SENTRY_ENVIRONMENT`

### 10.2 Health Endpoint

```
GET /api/health → { status: "ok" | "error", db: "connected" | "not_configured" | "disconnected" }
```

- Runs `SELECT 1` against Neon
- Returns 503 (`status: "error"`, `db: "disconnected"`) if DB disconnected
- Returns `200 { status: "ok", db: "not_configured" }` when `DATABASE_URL` is unset
- **UptimeRobot:** Monitor for HTTP 200 + keyword `connected`

### 10.3 AI Usage Logging

Table: `ai_usage_logs` (observability only — no quotas enforced)

```sql
SELECT date_trunc('day', created_at) AS day,
       action, model, count(*) AS generations, sum(tokens_used) AS tokens
FROM ai_usage_logs
GROUP BY 1,2,3 ORDER BY 1 DESC;
```

### 10.4 Vercel Web Analytics

- Mounted in web bundle (`<Analytics />`)
- Automatic page views on deployed Vercel URL
- Free Hobby plan

---

## 11. Rate Limiting

| Limiter   | Window | Max | Scope                                                      |
| --------- | ------ | --- | ---------------------------------------------------------- |
| General   | 60 sec | 60  | Per-IP, all `/api/*`                                       |
| AI Routes | 60 sec | 10  | Per IP and per authenticated Clerk account, AI routes only |

**Configuration:** `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, `AI_RATE_LIMIT_WINDOW_MS`, `AI_RATE_LIMIT_MAX`

---

## 12. Environment Variables

### 12.1 API (`apps/api/.env`)

| Variable                                | Required      | Default                 | Description                                                                       |
| --------------------------------------- | ------------- | ----------------------- | --------------------------------------------------------------------------------- |
| `PORT`                                  | ❌            | 3000                    | API port                                                                          |
| `CLERK_SECRET_KEY`                      | Prod only     | —                       | Clerk secret for JWT verification                                                 |
| `CLERK_PUBLISHABLE_KEY`                 | ❌            | —                       | For reference                                                                     |
| `DATABASE_URL`                          | Prod only     | —                       | Neon PostgreSQL connection string                                                 |
| `AI_PROVIDER_ENCRYPTION_KEY`            | For providers | —                       | AES-256-GCM key (64-char hex / base64 / passphrase); user providers only          |
| `AI_PROVIDER_PRIVATE_ORIGINS`           | ❌            | —                       | Comma-separated allowed private provider origins (literal IPs, no trailing slash) |
| `NEON_OBJECT_STORAGE_BUCKET`            | ❌            | —                       | Object storage bucket                                                             |
| `NEON_OBJECT_STORAGE_ACCESS_KEY_ID`     | ❌            | —                       | Object storage access key                                                         |
| `NEON_OBJECT_STORAGE_SECRET_ACCESS_KEY` | ❌            | —                       | Object storage secret                                                             |
| `NEON_OBJECT_STORAGE_ENDPOINT`          | ❌            | —                       | Custom endpoint (optional)                                                        |
| `CORS_ORIGIN`                           | ❌            | `http://localhost:5173` | Allowed web origin                                                                |
| `CLOUDFLARE_ACCOUNT_ID`                 | ❌            | —                       | For TTS                                                                           |
| `CLOUDFLARE_API_TOKEN`                  | ❌            | —                       | For TTS                                                                           |
| `SENTRY_DSN`                            | ❌            | —                       | Sentry error tracking                                                             |
| `SENTRY_ENVIRONMENT`                    | ❌            | —                       | Sentry environment name                                                           |
| `SENTRY_TRACES_SAMPLE_RATE`             | ❌            | 0                       | Transaction sampling                                                              |
| `RATE_LIMIT_WINDOW_MS`                  | ❌            | 60000                   | General rate limit window                                                         |
| `RATE_LIMIT_MAX`                        | ❌            | 60                      | General rate limit max                                                            |
| `AI_RATE_LIMIT_WINDOW_MS`               | ❌            | 60000                   | AI rate limit window                                                              |
| `AI_RATE_LIMIT_MAX`                     | ❌            | 10                      | AI rate limit max                                                                 |

### 12.2 Web (`apps/web/.env`)

| Variable                     | Required | Default                 | Description           |
| ---------------------------- | -------- | ----------------------- | --------------------- |
| `VITE_CLERK_PUBLISHABLE_KEY` | ✅       | —                       | Clerk publishable key |
| `VITE_API_URL`               | ❌       | `http://localhost:3000` | Backend base URL      |
| `VITE_SENTRY_DSN`            | ❌       | —                       | Sentry DSN for web    |
| `VITE_SENTRY_ENVIRONMENT`    | ❌       | —                       | Sentry environment    |

---

## 13. Development Workflow

### 13.1 Commands

```bash
# Install
pnpm install          # or: make install

# Dev (all)
pnpm dev              # API :3000, Web :5173
pnpm --filter @english-learning/web dev
pnpm --filter @english-learning/api dev

# Quality
pnpm check            # Biome + tsc (all workspaces) — RUN BEFORE PUSH
pnpm test             # Vitest (web + shared + api); see AGENTS.md for clean-env caveat
pnpm lint             # Biome lint
pnpm format           # Biome format (write)
pnpm format:check     # Biome format (check only)
pnpm typecheck        # tsc --noEmit (all)

# Database
pnpm db:generate      # Drizzle generate
pnpm db:migrate       # Drizzle migrate
pnpm db:push          # Drizzle push (dev only)
pnpm db:seed          # Seed reference data

# API smoke test (needs DATABASE_URL)
pnpm smoke            # Runs apps/api/src/smoke.ts

# Build
pnpm build            # Turbo build all
pnpm --filter @english-learning/web build
pnpm --filter @english-learning/api build

# Clean
make clean
```

### 13.2 Branch Strategy

- CI (`.github/workflows/check.yml`) triggers on pushes to `delvelop` (note
  spelling) and `main`, and on pull requests.
- Feature branches use descriptive prefixes (`feat/...`, `fix/...`,
  `chore/...`); verify the current checkout with `git branch`.

### 13.3 Pre-Push Checklist

```bash
pnpm check   # Must be green (Biome + TypeScript)
```

`pnpm test` is available locally. CI currently runs only `pnpm check` and
`pnpm build`; the clean-environment API auth tests require Clerk configuration
and DB-backed suites skip without `DATABASE_URL`.

---

## 14. Deployment

### 14.1 Web → Vercel (Static)

```bash
pnpm --filter @english-learning/web build
# Output: apps/web/dist
# Vercel: Framework = Vite, Output = dist
```

**Env:** `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_API_URL`, `VITE_SENTRY_DSN`

### 14.2 API → Vercel (Serverless)

- Deployed only as a Vercel serverless service from `apps/api` (root
  `vercel.json`, `framework: "hono"`).
- `pnpm --filter @english-learning/api build` runs `tsc` with `noEmit: true`
  (type-check only); Vercel bundles the Hono entrypoint. There is no `dist/`
  output and no standalone `start` script.
- Local development uses `tsx watch src/dev.ts` (`@hono/node-server`).

**Env:** All API variables from §12.1

### 14.3 Database

- **Neon PostgreSQL** (managed)
- Run migrations via `drizzle-kit migrate` in CI/CD or manually

### 14.4 Object Storage

- **Neon Object Storage** (configure bucket + credentials if URL construction is needed)
- Intentional stub (owner decision M-3): no bytes are uploaded; `/api/media` only validates and returns a constructed URL

---

## 15. Security Considerations

| Area                 | Measure                                                                  |
| -------------------- | ------------------------------------------------------------------------ |
| **Auth**             | Clerk JWT verification; no custom auth logic                             |
| **API Keys**         | User providers encrypted at rest (AES-256-GCM); never returned to client |
| **Encryption Key**   | `AI_PROVIDER_ENCRYPTION_KEY` — generate: `openssl rand -hex 32`          |
| **Rate Limiting**    | Per-IP fixed window, plus a per-account limit on AI routes               |
| **CORS**             | Single origin (`CORS_ORIGIN`)                                            |
| **Body Limits**      | 12 MB max (above media cap)                                              |
| **Secure Headers**   | `hono/secure-headers` middleware                                         |
| **Input Validation** | Zod on every endpoint (query + JSON body)                                |
| **Error Handling**   | Consistent `{ error, code }`; no stack traces leaked                     |
| **Sentry**           | 4xx dropped; only 5xx + unexpected captured                              |

---

## 16. Known Limitations & Future Work

| Area                    | Current State                                                                                                                                       | Planned                                         |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| **Neon Object Storage** | Intentional stub (URL construction only; owner decision M-3)                                                                                        | None — kept as documented stub                  |
| **Tests**               | Vitest suites in `web`/`shared`/`api`; API clean-env auth tests need Clerk config; DB suites skip without `DATABASE_URL`; CI does not run tests yet | Stabilize env isolation and wire CI tests (R-9) |
| **Spaced Repetition**   | Basic mastery score (0-100)                                                                                                                         | SM-2 or FSRS scheduler                          |
| **Offline Support**     | None                                                                                                                                                | Service worker + IndexedDB                      |
| **Mobile App**          | Web only                                                                                                                                            | React Native / Capacitor                        |
| **Admin Panel**         | None                                                                                                                                                | Separate admin workspace                        |

---

## 17. Key Source Files Reference

| File                                                            | Purpose                                                       |
| --------------------------------------------------------------- | ------------------------------------------------------------- |
| `apps/api/src/index.ts`                                         | App composition, middleware stack, error contract             |
| `apps/api/src/config/env.ts`                                    | Zod-validated environment (single source of truth)            |
| `apps/api/src/db/schema.ts`                                     | Drizzle schema + relations                                    |
| `apps/api/src/middlewares/auth.middleware.ts`                   | `requireAuth`, `withUser`                                     |
| `apps/api/src/middlewares/rate-limit.ts`                        | Fixed-window per-IP and AI limiter                            |
| `apps/api/src/lib/ai.ts`                                        | OpenAI-compatible JSON adapter (user provider only)           |
| `apps/api/src/lib/srs.ts`                                       | Pure SRS next-state calculation                               |
| `apps/api/src/lib/encryption.ts`                                | AES-256-GCM for provider keys                                 |
| `apps/api/src/lib/storage.ts`                                   | Neon Object Storage adapter (stub upload)                     |
| `apps/api/src/modules/learning-items/learning-items.service.ts` | User-scoped Vault CRUD, serialization and contexts            |
| `apps/api/src/modules/analyzer/analyzer.service.ts`             | Text analysis + expression extraction                         |
| `apps/api/src/modules/discovery/discovery.service.ts`           | Discovery card generation                                     |
| `apps/api/src/modules/study/study.service.ts`                   | Queue, exercise generation/reuse, atomic grading and replay   |
| `apps/api/src/modules/ai/ai.usage.ts`                           | Shared generation+usage-logging wrappers                      |
| `apps/api/src/modules/ai/ai.prompts.ts`                         | System prompts (Spanish teacher personas)                     |
| `apps/web/src/hooks/useSpeechAudio.ts`                          | Shared TTS audio playback hook                                |
| `apps/web/src/features/study/study.helpers.ts`                  | Tokenizer, progress, error classification, query invalidation |
| `apps/web/src/App.tsx`                                          | Routing + auth guard                                          |
| `apps/web/src/main.tsx`                                         | Providers: Clerk, TanStack Query, Theme, i18n, Sentry         |
| `apps/web/src/pages/StudyPage.tsx`                              | SRS study session flow                                        |
| `packages/shared/src/index.ts`                                  | All shared Zod schemas + inferred types                       |
| `turbo.json`                                                    | Turborepo pipeline                                            |
| `biome.json`                                                    | Lint/format config                                            |

---

## 18. Glossary

| Term               | Meaning                                                                            |
| ------------------ | ---------------------------------------------------------------------------------- |
| **BYOK**           | Bring Your Own Key — user provides their own AI provider                           |
| **CEFR**           | Common European Framework of Reference (A1–C2 levels)                              |
| **Clerk**          | Authentication-as-a-service provider                                               |
| **Drizzle**        | Type-safe SQL ORM for TypeScript                                                   |
| **Hono**           | Lightweight, fast web framework for edge/serverless                                |
| **Mistral**        | One example user-configurable provider (`https://api.mistral.ai/v1`); not built in |
| **Neon**           | Serverless PostgreSQL + Object Storage                                             |
| **PER-XX**         | Product Engineering Request (design doc)                                           |
| **SRS**            | Spaced Repetition System (due queue + review scheduling)                           |
| **TanStack Query** | Server state management (caching, mutations)                                       |
| **Turborepo**      | Monorepo build orchestration                                                       |

---

_Generated from codebase inspection. Update when architecture changes._
