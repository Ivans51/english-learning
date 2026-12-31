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
    Mistral["Mistral AI<br/>default server AI"]
    BYOK["User AI providers<br/>OpenAI-compatible (BYOK)"]
    Cloudflare["Cloudflare Workers AI<br/>TTS + Whisper STT"]
  end

  Web -->|"HTTPS /api/*"| API
  Web -->|"sign-in + JWT"| Clerk
  Web -.-> WebAnalytics
  Web -.-> WebSentry
  API -->|"verify JWT"| Clerk
  API -->|"Drizzle / SQL"| DB
  API -.->|"returns constructed URL only"| Storage
  API --> Mistral
  API -->|"when active provider set"| BYOK
  API -->|"TTS + STT"| Cloudflare
  API -.->|"5xx + unexpected errors"| WebSentry
```

### 1.1 Repository Structure (Turborepo Monorepo)

```
english-learning/
├── apps/
│   ├── web/                    # React 19 + Vite 8 + TypeScript
│   │   ├── src/
│   │   │   ├── features/       # auth, categories, chat, practice, profile, study, topics, translate, words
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
│       │   ├── lib/            # External service adapters (Mistral, Cloudflare, storage, errors, level)
│       │   ├── middlewares/    # Auth (requireAuth, withUser), rate-limit
│       │   ├── modules/        # health, media, users, categories, chat, words, topics, practice, providers, translate, study, ai
│       │   └── test/           # Vitest suites (routes, cache, providers, lib, topics)
│       └── drizzle/            # SQL migrations (additive only)
├── packages/
│   └── shared/                 # Zod v4 schemas + inferred TypeScript types
│       └── src/schemas/        # ai, category, chat, level, practice, provider, study, topic, user, word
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

| Layer                   | Technology                          | Version          | Purpose                                              |
| ----------------------- | ----------------------------------- | ---------------- | ---------------------------------------------------- |
| **Package Manager**     | pnpm                                | 9.15.0           | Workspace management, fast installs                  |
| **Build Orchestration** | Turborepo                           | 2.11.14          | Parallel builds, caching                             |
| **Language**            | TypeScript                          | 5.9.3            | Type safety across stack                             |
| **Linting/Format**      | Biome                               | 2.6.9            | Fast lint + format (replaced ESLint/Prettier)        |
| **Frontend Framework**  | React                               | 19.3.1           | UI with concurrent features                          |
| **Build Tool (Web)**    | Vite                                | 8.4.0            | Dev server, production build                         |
| **Routing (Web)**       | React Router                        | 7.18.7           | Client-side routing                                  |
| **State/Data Fetching** | TanStack Query                      | 5.108.4          | Server state, caching, mutations                     |
| **Forms**               | React Hook Form + Zod               | 7.92.0 / 4.6.7   | Validation, type-safe forms                          |
| **UI Primitives**       | Radix UI + class-variance-authority | 1.8.1 / 0.7.1    | Accessible, unstyled components                      |
| **Styling**             | Tailwind CSS                        | 4.3.5            | Utility-first CSS (Vite plugin)                      |
| **Auth (Client)**       | @clerk/react                        | 6.19.7           | Clerk React SDK                                      |
| **Auth (Server)**       | @hono/clerk-auth                    | 3.1.1            | JWT verification middleware                          |
| **Backend Framework**   | Hono                                | 4.13.23          | Lightweight, fast web framework                      |
| **Validation (API)**    | @hono/zod-validator                 | 0.9.1            | Request validation with Zod                          |
| **Database**            | Neon PostgreSQL                     | —                | Serverless Postgres                                  |
| **ORM**                 | Drizzle ORM                         | 0.45.4           | Type-safe SQL, migrations                            |
| **DB Driver**           | @neondatabase/serverless            | 1.2.2            | Neon HTTP/WebSocket driver                           |
| **Object Storage**      | Neon Object Storage                 | —                | Configured adapter; upload is a stub                 |
| **AI (Default)**        | Mistral AI                          | 4.0.0            | `mistral-small-latest` for JSON-mode generations     |
| **AI (BYOK)**           | OpenAI-compatible                   | —                | User-provided endpoints (OpenAI, Groq, Ollama, etc.) |
| **Encryption**          | Web Crypto API (AES-256-GCM)        | —                | Provider API keys at rest                            |
| **TTS/STT**             | Cloudflare Workers AI               | —                | Deepgram Aura 2 (TTS) + Whisper (STT)                |
| **Tests**               | Vitest                              | 4.1.0            | API route/cache/unit + shared Zod tests              |
| **Observability**       | Sentry                              | 11.21.0          | Error tracking (free tier)                           |
| **Analytics**           | Vercel Web Analytics                | 2.0.1            | Page views (free Hobby)                              |
| **i18n**                | i18next + react-i18next             | 27.2.11 / 18.0.3 | Spanish/English translations                         |

---

## 3. Data Model

Schema source: `apps/api/src/db/schema.ts`; migrations in `apps/api/drizzle/`.

The Mermaid diagram below is the canonical ERD; the table list then summarizes
each table's purpose. Standalone HTML diagrams were removed (owner decision
M-6).

### 3.1 ERD

```mermaid
erDiagram
  users ||--o{ words : owns
  users ||--o{ user_word_progress : tracks
  users ||--o{ user_word_explanations : requests
  users ||--o{ personal_word_explanations : owns
  users ||--o{ topics : creates
  users ||--o{ personal_topic_explanations : owns
  users ||--o{ ai_providers : configures
  users ||--o{ ai_usage_logs : generates

  categories ||--o{ words : classifies
  words ||--o{ user_word_progress : progress
  words ||--o{ user_word_explanations : explained
  words ||--o{ personal_word_explanations : cached
  topics ||--o{ personal_topic_explanations : cached

  users {
    uuid id PK
    text clerk_id UK
    text display_name
    text english_level
    text native_language
    int daily_goal_words
    int streak
    timestamp created_at
    timestamp updated_at
  }

  categories {
    uuid id PK
    text slug UK
    text name
    text description
    text icon
    int sort_order
  }

  words {
    uuid id PK
    uuid user_id FK "NULL = official catalog"
    uuid category_id FK
    text term
    text translation
    text phonetic
    text audio_url
    text level
    int sort_order
    jsonb ai_explanation
    jsonb shared_explanation
    timestamp created_at
  }

  user_word_progress {
    uuid id PK
    uuid user_id FK
    uuid word_id FK
    text status "new | learning | mastered"
    int times_reviewed
    bool is_favorite
    timestamp last_reviewed_at
    int mastery_score
    jsonb checks_passed
  }

  user_word_explanations {
    uuid user_id PK,FK
    uuid word_id PK,FK
    jsonb explanation
  }

  personal_word_explanations {
    uuid word_id PK,FK
    uuid user_id PK,FK
    jsonb content
  }

  topics {
    uuid id PK
    text slug UK
    text title
    text level
    text summary
    jsonb content_ai "legacy, not served"
    jsonb shared_explanation
    uuid created_by_user_id FK "NULL = official"
  }

  personal_topic_explanations {
    uuid topic_id PK,FK
    uuid user_id PK,FK
    jsonb content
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

| Table                         | Purpose / key fields                                                                                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `users`                       | Clerk profile mirror: `clerk_id`, `english_level`, `native_language`, `daily_goal_words`, `streak`                                                           |
| `categories`                  | Word filters: `slug`, `name`, `description`, `icon`, `sort_order`                                                                                            |
| `words`                       | Catalog (`user_id NULL`) and personal words; `term`, `translation`, `phonetic`, `audio_url`, `level`, `sort_order`, `ai_explanation`, `shared_explanation`   |
| `user_word_progress`          | Per-user word state: `status` (`new`/`learning`/`mastered`), `mastery_score`, `checks_passed`, favorite/review fields                                        |
| `user_word_explanations`      | Per-user cache for official word explanations (`user_id`, `word_id`, `explanation`)                                                                          |
| `personal_word_explanations`  | Private per-user cache produced by a user's own AI provider (`user_id`, `word_id`, `content`)                                                                |
| `topics`                      | Grammar topics: `slug`, `title`, `level`, `summary`, `shared_explanation`; legacy `content_ai` retained but not served; `created_by_user_id` NULL = official |
| `personal_topic_explanations` | Private per-user topic explanation cache (`user_id`, `topic_id`, `content`)                                                                                  |
| `ai_providers`                | User OpenAI-compatible endpoints: `base_url`, encrypted `api_key`, `model`, `is_active`                                                                      |
| `ai_usage_logs`               | Observability-only usage rows: `user_id`, `action`, `model`, `tokens_used`                                                                                   |

### 3.3 Key Design Decisions

| Decision                                | Rationale                                                                                                           |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `words.user_id` nullable                | `NULL` = official catalog word (visible to all); UUID = student's personal word (private)                           |
| `user_word_progress` separate           | Two students can have different mastery states for the same global word                                             |
| Explanation caches split per provenance | Shared server output can be reused; personal-provider output is cached only for its owner                           |
| `topics.content_ai` legacy column       | Retained for migration compatibility; current reads/writes use `shared_explanation` / `personal_topic_explanations` |
| `ai_providers.api_key` encrypted        | AES-256-GCM with `AI_PROVIDER_ENCRYPTION_KEY`; never returned to client                                             |
| Single active provider per user         | `is_active` boolean, enforced at application level                                                                  |
| Additive-only Drizzle migrations        | No destructive schema changes; safe for production                                                                  |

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
│   └─ External services (Mistral, Cloudflare, Neon Storage)     │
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

| Method | Path                                 | Rate limit  | Description                                                                             |
| ------ | ------------------------------------ | ----------- | --------------------------------------------------------------------------------------- |
| GET    | `/api/health`                        | General     | Health check + DB connectivity (public)                                                 |
| GET    | `/api/profile`                       | General     | User profile (level, streak, goal)                                                      |
| PATCH  | `/api/profile`                       | General     | Update profile                                                                          |
| GET    | `/api/categories`                    | General     | Word categories with word counts                                                        |
| GET    | `/api/words`                         | General     | List visible words (`category`, `q`, `scope`, `page`, `limit`)                          |
| POST   | `/api/words`                         | General     | Register personal word                                                                  |
| PATCH  | `/api/words/:id`                     | General     | Edit an owned personal word                                                             |
| DELETE | `/api/words/:id`                     | General     | Delete an owned personal word                                                           |
| POST   | `/api/words/complete`                | AI (10/min) | AI-complete word (translation, phonetic, category)                                      |
| POST   | `/api/words/:id/explain`             | AI (10/min) | Cache-first per-user AI explanation                                                     |
| GET    | `/api/topics`                        | General     | Topic titles + per-user visible content, no generation                                  |
| POST   | `/api/topics/generate`               | AI (10/min) | Create a personal topic draft (title from user)                                         |
| GET    | `/api/topics/:slug`                  | AI (10/min) | Topic + cached explanation (generates on first miss)                                    |
| DELETE | `/api/topics/:slug`                  | General     | Delete an owned personal topic                                                          |
| POST   | `/api/translate`                     | AI (10/min) | Translate en↔es with optional auto-detection                                            |
| GET    | `/api/study/random`                  | General     | Random visible words (`category`, `level`, `excludeIds`, `limit`, `wordId`)             |
| POST   | `/api/study/:wordId/pack`            | AI (10/min) | Study pack generation (in-memory per-process cache)                                     |
| POST   | `/api/study/:wordId/evaluate`        | AI (10/min) | AI evaluation for definition/translation/dictation tabs                                 |
| POST   | `/api/study/:wordId/evaluate-speech` | AI (10/min) | Whisper transcription + AI speaking evaluation                                          |
| POST   | `/api/study/:wordId/status`          | General     | Manual mastered/new toggle                                                              |
| POST   | `/api/study/:wordId/complete`        | General     | Complete session (average >= 60 enforced server-side)                                   |
| POST   | `/api/practice/tts`                  | AI (10/min) | Text → audio (Cloudflare Deepgram Aura 2)                                               |
| POST   | `/api/chat`                          | AI (10/min) | Tutor chat; one JSON model turn serialized as SSE (`delta`/`correction`/`done`/`error`) |
| POST   | `/api/chat/random-topic`             | AI (10/min) | AI-picked conversation starter                                                          |
| POST   | `/api/media`                         | General     | Storage stub: validate file and return constructed `{ key, url }`                       |
| GET    | `/api/providers`                     | General     | List user's AI providers (key never returned)                                           |
| POST   | `/api/providers`                     | General     | Add provider (first = active)                                                           |
| PATCH  | `/api/providers/:id`                 | General     | Update provider                                                                         |
| POST   | `/api/providers/:id/activate`        | General     | Set active provider                                                                     |
| DELETE | `/api/providers/:id`                 | General     | Remove provider                                                                         |

The legacy Phase A/B endpoints were removed; `/api/practice/tts` is the only
remaining route under `/api/practice`.

### 4.3 Error Contract

**All errors:** `{ error: string, code: string }`

| Code                        | HTTP | Meaning                                   |
| --------------------------- | ---- | ----------------------------------------- |
| `UNAUTHORIZED`              | 401  | Missing/invalid Clerk JWT                 |
| `NO_CLERK`                  | 503  | `CLERK_SECRET_KEY` not configured         |
| `NOT_FOUND`                 | 404  | Resource not found / not accessible       |
| `VALIDATION_ERROR`          | 400  | Zod request validation failed             |
| `WORD_EXISTS`               | 409  | Duplicate personal word                   |
| `TOPIC_EXISTS`              | 409  | Duplicate topic slug                      |
| `UNKNOWN_CATEGORY`          | 400  | Invalid category ID                       |
| `RATE_LIMITED`              | 429  | Rate limit exceeded                       |
| `AI_NOT_CONFIGURED`         | 503  | No `MISTRAL_API_KEY` and no user provider |
| `ENCRYPTION_NOT_CONFIGURED` | 503  | `AI_PROVIDER_ENCRYPTION_KEY` missing      |
| `AI_FAILED`                 | 502  | Model error / schema validation failed    |
| `BODY_TOO_LARGE`            | 413  | Request body > 12 MB                      |
| `AUDIO_TOO_LARGE`           | 400  | Audio clip > 2 MB                         |
| `NO_STORAGE`                | 503  | Object storage credentials not configured |
| `INTERNAL_ERROR`            | 500  | Unexpected server error                   |

---

## 5. AI Integration Architecture

### 5.1 Dual-Backend Design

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
│       └─► No provider? ──► Use server Mistral key                 │
│               (MISTRAL_API_KEY, mistral-small-latest)              │
│                                                                    │
├────────────────────────────────────────────────────────────────────┤
│  Complete JSON Mode (all structured generations)                   │
│  • response_format: { type: "json_object" }                       │
│  • Zod schema validation on every response                        │
│  • Failures: never cached, logged to Sentry, return AI_FAILED     │
│                                                                    │
├────────────────────────────────────────────────────────────────────┤
│  Tutor Chat Serialization (free-form tutor chat)                  │
│  • One validated JSON turn (`reply` + optional `correction`)      │
│  • Route emits the turn as SSE events: delta/correction/done      │
│  • Same dual-backend support                                      │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

### 5.2 AI Actions & Caching Strategy

| Action            | Endpoint                              | Cache                                                                                           | Model          | Tokens Logged |
| ----------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------- | ------------- |
| Word Explanation  | `POST /words/:id/explain`             | `user_word_explanations` / personal `personal_word_explanations` / owner `words.ai_explanation` | Mistral / User | ✅            |
| Topic Draft       | `POST /topics/generate`               | ❌ (creates topic row)                                                                          | Mistral / User | ✅            |
| Topic Explanation | `GET /topics/:slug`                   | Shared `topics.shared_explanation` or `personal_topic_explanations`                             | Mistral / User | ✅            |
| Word Completion   | `POST /words/complete`                | ❌ (dialog helper)                                                                              | Mistral / User | ✅            |
| Study Pack        | `POST /study/:wordId/pack`            | In-memory per-process `packCache` (M-7; per instance, tagged by provider revision)              | Mistral / User | ✅            |
| Study Evaluation  | `POST /study/:wordId/evaluate`        | ❌                                                                                              | Mistral / User | ✅            |
| Speech Evaluation | `POST /study/:wordId/evaluate-speech` | ❌ (Whisper transcript + AI grade)                                                              | Mistral / User | ✅            |
| Translate         | `POST /translate`                     | ❌ (auto-detect adds one model call)                                                            | Mistral / User | ✅            |
| Random Topic      | `POST /chat/random-topic`             | ❌                                                                                              | Mistral / User | ✅            |
| Free-form Chat    | `POST /chat`                          | ❌ (one JSON turn serialized as SSE; session-only in web)                                       | Mistral / User | ✅            |

All successful generations attempt to record one usage row through
`apps/api/src/modules/ai/ai.usage.ts` (`generateWithUsage` / `generateForUser`).
The insert is best-effort: if it fails, the generation still succeeds and the
error is logged; it is reported to Sentry only when `SENTRY_DSN` is configured.

**Cache-first rule:** Check Neon first → generate only on miss → persist → serve.
**Failed generations are never cached** (prevents poisoning).

**Study pack cache (accepted decision M-7):** `packCache` in
`apps/api/src/modules/study/study.service.ts` is an in-memory, per-process
`Map`. This is accepted for the current Vercel serverless topology: entries are
not shared across instances, so multiple instances regenerate the same study
pack independently when each handles a cold request. The cache is keyed by
user, word, direction, level and difficulty, and each entry is tagged with a
provider revision (an HMAC of the active provider configuration, without
retaining the API key). `refresh=1` bypasses and replaces the entry. The cache
implementation is intentionally unchanged.

### 5.3 User-Provided Providers (BYOK)

- **Storage:** `ai_providers` table, `api_key` encrypted at rest (AES-256-GCM)
- **Key derivation:** 64-char hex, base64 32-byte, or passphrase → SHA-256 → 32 bytes
- **Client exposure:** Never returned; API only exposes `hasApiKey: boolean`
- **Activation:** Exactly one active per user (`is_active`); first added becomes active
- **Compatibility:** Any OpenAI Chat Completions compatible endpoint (OpenAI, OpenRouter, Groq, Ollama, LM Studio, etc.)
- **Fallback:** Server `MISTRAL_API_KEY` used when no active provider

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

- **Row-level:** `words.user_id` (NULL = global, UUID = owner only)
- **Progress:** `user_word_progress.user_id` FK ensures isolation
- **Providers:** `ai_providers.user_id` FK + cascade delete
- **Topics:** `created_by_user_id` NULL = official, UUID = student-created

---

## 7. Frontend Architecture

### 7.1 Routes & Feature Structure

Routes in `apps/web/src/App.tsx`: `/` redirects to `/translate`; signed-in app
shell has `/translate`, `/words`, `/study`, `/topics`, `/topics/:slug`, and
`/profile`; auth routes are `/sign-in/*` and `/sign-up/*`. The tutor chat is a
modal (`ChatDialog` inside `ChatProvider`) opened from the floating `ChatFab`
or `Ctrl/Cmd+K`, not a standalone route.

```
src/features/
├── auth/              # Clerk helper hooks (useClerkAppearance)
├── categories/        # useCategories + categories.api.ts
├── chat/              # ChatProvider, ChatDialog/ChatPanel/ChatFab, useChat, useTutorSpeech, chat.api.ts (SSE)
├── practice/          # practice.api.ts (fetchSpeech blob helper)
├── profile/           # ProfileForm, ProviderSettings, ProviderForm, hooks, profile/providers API
├── study/             # StudyPage components, useStudyRecorder, study API/constants
├── topics/            # TopicCard/Explanation/AddTopicDialog/Filter, topic hooks/API
├── translate/         # TranslateResultCard, AddTranslatedWordDialog, translate hook/API
└── words/             # WordList, WordDetailSheet, dialogs, filters, word hooks/API
```

Shared client helpers live in `apps/web/src/lib/api.ts`: `apiFetch` handles
tokens/errors, `apiJson` and `apiJsonBody` handle JSON requests; `fetchSpeech`
keeps its blob response and `streamChat` keeps its incremental SSE reader.

### 7.2 Data Fetching (TanStack Query)

- **Queries:** `useWords`, `useCategories`, `useTopics`, `useTopic`, `useProfile`, `useProviders`
- **Mutations:** `useRegisterWord`, `useBulkRegisterWords`, `useUpdateWord`, `useDeleteWord`, `useExplainWord`, `useSetStudyStatus`, `useUpdateProfile`, provider mutations, topic create/delete, `useTranslate`
- **Cache keys:** Structured per feature (`['words', query]`, `['topics']`, etc.)
- **Invalidation:** Targeted (e.g. `queryClient.invalidateQueries({ queryKey: ['words'] })`)

### 7.3 Internationalization (i18next)

- **Languages:** Spanish (default) + English
- **Namespaces:** `common`, `words`, `topics`, `study`, `profile`, `chat`, `auth`
- **Detection:** `localStorage` → `navigator.language` → fallback `es`
- **Usage:** `const { t } = useTranslation()`

### 7.4 Key UI Flows

#### Translate Page (`/translate`)

- Source/target language controls, auto-detect, text input and result card
  (`TranslateResultCard`) with listen (Cloudflare TTS; if playback fails an
  error is shown, with no browser speechSynthesis fallback), copy,
  and "Add to my words" (`AddTranslatedWordDialog`).
- `useTranslate` calls `POST /api/translate`.

#### Words Page (`/words`)

- Search, scope filter (official/mine/all), category filter, pagination, and
  add/edit/delete/bulk-add dialogs.
- Word list shows translation/mastery state; tapping a word opens
  `WordDetailSheet` with cached AI explanation (`POST /words/:id/explain`),
  edit/delete actions, and audio playback.
- "Study" navigates to `/study?wordId=...`; word audio uses Cloudflare TTS and
  shows an error if playback fails.
- `hideMastered` is a strict query-string boolean (`"true"`/`"false"`, absent =
  `false`; anything else is 400) applied in SQL before count and pagination, so
  the list, total and page count stay coherent.

#### Study Page (`/study`)

- Random word queue or a selected `wordId`; filters by category/level/difficulty.
- Four tabs (`definition`, `translation`, `dictation`, `speaking`) use a
  one-call study pack (`POST /study/:wordId/pack`) for prompts and evaluate via
  `POST /study/:wordId/evaluate` or `POST /study/:wordId/evaluate-speech`.
- `useStudyRecorder` owns `MediaRecorder`/`getUserMedia` capture and elapsed
  time; speaking evaluation uses Cloudflare Whisper transcription first.
- Summary completes the session (`POST /study/:wordId/complete`, average >= 60)
  and supports manual mastered/new status toggles.

#### Topics Page (`/topics` + `/topics/:slug`)

- List shows topics (titles, search/scope filter), no generation on list.
- Detail (`GET /topics/:slug`) generates + caches the explanation on first open.
- Users can create a personal topic (`POST /topics/generate`) and delete owned
  topics.

#### Profile Page (`/profile`)

- Edit display name, English level, daily goal; manage encrypted AI providers
  (`ProviderSettings`/`ProviderForm`) and sign out.

#### Chat Modal (floating button / `Ctrl/Cmd+K`)

- `useChat` sends `POST /api/chat` via `streamChat` and consumes SSE events
  (`delta`, `correction`, `done`, `error`); the conversation is session-only in
  React state and history is capped server-side by `AI_CHAT_HISTORY`.
- `useTutorSpeech` plays replies with Cloudflare TTS + browser fallback, sharing
  one audio player and cancelling on close.
- `POST /api/chat/random-topic` supplies conversation starter chips.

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

| File                     | Content                                              |
| ------------------------ | ---------------------------------------------------- |
| `categories.json`        | 8 categories (Verbos frasales, Viajes, Comida, etc.) |
| `essential-verbs.json`   | ~50 core verbs (A1-A2)                               |
| `phrasal-verbs.json`     | ~100 phrasal verbs                                   |
| `animals.json`           | Animal vocabulary                                    |
| `fruits-vegetables.json` | Food vocabulary                                      |
| `numbers.json`           | Numbers, ordinals                                    |
| `daily-expressions.json` | Common phrases                                       |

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
       │
       ▼
Client stores URL in word.audio_url (or other fields)
```

### 9.2 Current Limitations

- **Intentional stub (owner decision M-3):** `uploadMedia` checks credentials and returns a constructed URL; it does not upload bytes, and no real upload is planned for now (the `deleteMedia` helper was removed as unused in the cleanup).
- `POST /api/media` returns 503 `NO_STORAGE` when storage credentials are absent.
- **URL format:** `${NEON_OBJECT_STORAGE_ENDPOINT ?? "https://<bucket>.objects.neon.storage"}/<url-encoded key>`.

---

## 10. Observability & Monitoring

### 10.1 Sentry (Free Developer Plan)

| Environment | DSN Variable      | Captures                                                       |
| ----------- | ----------------- | -------------------------------------------------------------- |
| API         | `SENTRY_DSN`      | Unhandled errors, Mistral JSON/schema failures, 5xx HttpErrors |
| Web         | `VITE_SENTRY_DSN` | React render crashes, unhandled promise rejections             |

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
| `MISTRAL_API_KEY`                       | ❌            | —                       | Default AI model key                                                              |
| `AI_PROVIDER_ENCRYPTION_KEY`            | For providers | —                       | AES-256-GCM key (64-char hex / base64 / passphrase)                               |
| `AI_PROVIDER_PRIVATE_ORIGINS`           | ❌            | —                       | Comma-separated allowed private provider origins (literal IPs, no trailing slash) |
| `NEON_OBJECT_STORAGE_BUCKET`            | ❌            | —                       | Object storage bucket                                                             |
| `NEON_OBJECT_STORAGE_ACCESS_KEY_ID`     | ❌            | —                       | Object storage access key                                                         |
| `NEON_OBJECT_STORAGE_SECRET_ACCESS_KEY` | ❌            | —                       | Object storage secret                                                             |
| `NEON_OBJECT_STORAGE_ENDPOINT`          | ❌            | —                       | Custom endpoint (optional)                                                        |
| `CORS_ORIGIN`                           | ❌            | `http://localhost:5173` | Allowed web origin                                                                |
| `CLOUDFLARE_ACCOUNT_ID`                 | ❌            | —                       | For TTS/STT                                                                       |
| `CLOUDFLARE_API_TOKEN`                  | ❌            | —                       | For TTS/STT                                                                       |
| `SENTRY_DSN`                            | ❌            | —                       | Sentry error tracking                                                             |
| `SENTRY_ENVIRONMENT`                    | ❌            | —                       | Sentry environment name                                                           |
| `SENTRY_TRACES_SAMPLE_RATE`             | ❌            | 0                       | Transaction sampling                                                              |
| `RATE_LIMIT_WINDOW_MS`                  | ❌            | 60000                   | General rate limit window                                                         |
| `RATE_LIMIT_MAX`                        | ❌            | 60                      | General rate limit max                                                            |
| `AI_RATE_LIMIT_WINDOW_MS`               | ❌            | 60000                   | AI rate limit window                                                              |
| `AI_RATE_LIMIT_MAX`                     | ❌            | 10                      | AI rate limit max                                                                 |
| `AI_CHAT_MAX_TOKENS`                    | ❌            | 250                     | Max tokens per chat turn                                                          |
| `AI_CHAT_HISTORY`                       | ❌            | 6                       | History turns sent to model                                                       |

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
pnpm test             # Vitest (shared + api); see AGENTS.md for clean-env caveat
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

| Area                     | Current State                                                                                                                                 | Planned                                         |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| **Neon Object Storage**  | Intentional stub (URL construction only; owner decision M-3)                                                                                  | None — kept as documented stub                  |
| **Study pack cache**     | In-memory per-process `packCache`; accepted for current topology (owner decision M-7); each instance regenerates independently                  | None — accepted; revisit only if topology changes |
| **Tests**                | Vitest suites in `shared`/`api`; API clean-env auth tests need Clerk config; DB suites skip without `DATABASE_URL`; CI does not run tests yet | Stabilize env isolation and wire CI tests (R-9) |
| **Spaced Repetition**    | Basic mastery score (0-100)                                                                                                                   | SM-2 or FSRS scheduler                          |
| **Offline Support**      | None                                                                                                                                          | Service worker + IndexedDB                      |
| **Mobile App**           | Web only                                                                                                                                      | React Native / Capacitor                        |
| **Admin Panel**          | None                                                                                                                                          | Separate admin workspace                        |

---

## 17. Key Source Files Reference

| File                                                    | Purpose                                               |
| ------------------------------------------------------- | ----------------------------------------------------- |
| `apps/api/src/index.ts`                                 | App composition, middleware stack, error contract     |
| `apps/api/src/config/env.ts`                            | Zod-validated environment (single source of truth)    |
| `apps/api/src/db/schema.ts`                             | Drizzle schema + relations                            |
| `apps/api/src/middlewares/auth.middleware.ts`           | `requireAuth`, `withUser`                             |
| `apps/api/src/middlewares/rate-limit.ts`                | Fixed-window per-IP limiter                           |
| `apps/api/src/lib/mistral.ts`                           | Dual-backend AI adapter (Mistral + OpenAI-compat)     |
| `apps/api/src/lib/encryption.ts`                        | AES-256-GCM for provider keys                         |
| `apps/api/src/lib/storage.ts`                           | Neon Object Storage adapter                           |
| `apps/api/src/modules/words/words.service.ts`           | Word CRUD, server-side filtering, explanations        |
| `apps/api/src/modules/ai/ai.service.ts`                 | All AI generations                                    |
| `apps/api/src/modules/ai/ai.usage.ts`                   | Shared generation+usage-logging wrappers              |
| `apps/api/src/modules/ai/ai.prompts.ts`                 | System prompts (Spanish teacher personas)             |
| `apps/api/src/modules/ai/ai.schemas.ts`                 | Zod schemas for AI JSON responses                     |
| `apps/web/src/hooks/useSpeechAudio.ts`                  | Shared TTS audio playback hook                        |
| `apps/web/src/features/study/hooks/useStudyRecorder.ts` | MediaRecorder microphone capture hook                 |
| `apps/web/src/App.tsx`                                  | Routing + auth guard                                  |
| `apps/web/src/main.tsx`                                 | Providers: Clerk, TanStack Query, Theme, i18n, Sentry |
| `apps/web/src/pages/StudyPage.tsx`                      | Four-tab study flow + session completion              |
| `packages/shared/src/index.ts`                          | All shared Zod schemas + inferred types               |
| `turbo.json`                                            | Turborepo pipeline                                    |
| `biome.json`                                            | Lint/format config                                    |

---

## 18. Glossary

| Term               | Meaning                                                        |
| ------------------ | -------------------------------------------------------------- |
| **BYOK**           | Bring Your Own Key — user provides their own AI provider       |
| **CEFR**           | Common European Framework of Reference (A1–C2 levels)          |
| **Clerk**          | Authentication-as-a-service provider                           |
| **Drizzle**        | Type-safe SQL ORM for TypeScript                               |
| **Hono**           | Lightweight, fast web framework for edge/serverless            |
| **Mistral**        | Default AI model provider (`mistral-small-latest`)             |
| **Neon**           | Serverless PostgreSQL + Object Storage                         |
| **PER-XX**         | Product Engineering Request (design doc)                       |
| **SSE**            | Server-Sent Events (streaming chat)                            |
| **TanStack Query** | Server state management (caching, mutations)                   |
| **Turborepo**      | Monorepo build orchestration                                   |

---

_Generated from codebase inspection. Update when architecture changes._
