# English Learning Platform — Architecture & Technical Documentation

> **Status:** Current as of 2026-12-04  
> **Audience:** Developers, reviewers, onboarding engineers  
> **Scope:** End-to-end system architecture, data model, API design, AI integration, deployment

---

## 1. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         ENGLISH LEARNING PLATFORM                           │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌──────────────┐     HTTPS/JSON      ┌──────────────┐                     │
│  │   Web App    │ ◄─────────────────► │   API App    │                     │
│  │  (React 19)  │   /api/*            │   (Hono)     │                     │
│  │  Port 5173   │                     │  Port 3000   │                     │
│  └──────┬───────┘                     └──────┬───────┘                     │
│         │                                    │                              │
│         │ Clerk JWT                          │ Clerk JWT                    │
│         ▼                                    ▼                              │
│  ┌──────────────────────────────────────────────────────────┐               │
│  │                    CLERK AUTH                            │               │
│  │  (Identity, Sessions, JWTs, User Management)             │               │
│  └──────────────────────────────────────────────────────────┘               │
│                                    │                                       │
│         ┌──────────────────────────┼──────────────────────────┐            │
│         ▼                          ▼                          ▼            │
│  ┌───────────────┐        ┌───────────────┐        ┌───────────────┐      │
│  │ Neon PostgreSQL│        │Neon Obj Store │        │   AI Models   │      │
│  │ (Drizzle ORM)  │        │  (Media URLs) │        │  (Mistral +   │      │
│  │                │        │               │        │   User BYOK)  │      │
│  └───────────────┘        └───────────────┘        └───────────────┘      │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 1.1 Repository Structure (Turborepo Monorepo)

```
english-learning/
├── apps/
│   ├── web/                    # React 19 + Vite 8 + TypeScript
│   │   ├── src/
│   │   │   ├── features/       # Domain-driven: words, topics, practice, profile
│   │   │   ├── pages/          # Route-level components
│   │   │   ├── components/     # Shared UI (shadcn-style + Radix)
│   │   │   ├── lib/            # API client, utilities
│   │   │   └── i18n/           # i18next setup (ES/EN)
│   │   └── components.json     # shadcn config
│   └── api/                    # Hono + TypeScript
│       ├── src/
│       │   ├── index.ts        # App composition (middleware, error contract, routes)
│       │   ├── config/env.ts   # Zod-validated environment (single source of truth)
│       │   ├── db/             # Drizzle schema, connection, seed
│       │   ├── lib/            # External service adapters (Mistral, storage, errors)
│       │   ├── middlewares/    # Auth (requireAuth), rate-limit
│       │   └── modules/        # Domain modules (health, users, words, topics, ai, providers, practice, media, categories, chat)
│       └── drizzle/            # SQL migrations (additive only)
├── packages/
│   └── shared/                 # Zod v4 schemas + inferred TypeScript types
│       └── src/schemas/        # ai, category, chat, level, practice, provider, study, topic, user, word
├── docs/
│   ├── specs/                  # PER-XX design docs
│   └── diagrams/               # Architecture & ERD diagrams (HTML)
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
| **Build Orchestration** | Turborepo                           | 2.11.0           | Parallel builds, caching                             |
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
| **Object Storage**      | Neon Object Storage                 | —                | Media files (audio/images)                           |
| **AI (Default)**        | Mistral AI                          | 4.0.0            | `mistral-small-latest` for JSON-mode generations     |
| **AI (BYOK)**           | OpenAI-compatible                   | —                | User-provided endpoints (OpenAI, Groq, Ollama, etc.) |
| **Encryption**          | Web Crypto API (AES-256-GCM)        | —                | Provider API keys at rest                            |
| **TTS/STT**             | Cloudflare Workers AI               | —                | Deepgram Aura 2 (TTS) + Whisper (STT)                |
| **Observability**       | Sentry                              | 11.21.0          | Error tracking (free tier)                           |
| **Analytics**           | Vercel Web Analytics                | 2.0.1            | Page views (free Hobby)                              |
| **i18n**                | i18next + react-i18next             | 27.2.11 / 18.0.3 | Spanish/English translations                         |

---

## 3. Data Model (ERD)

### 3.1 Core Tables

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                                    users                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│ id (PK, UUID)          │ clerk_id (UK)  │ display_name                     │
│ english_level          │ native_language│ daily_goal_words                 │
│ streak                 │ created_at     │ updated_at                       │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
              ┌─────────────────────┼─────────────────────┐
              ▼                     ▼                     ▼
┌───────────────────────┐ ┌───────────────────┐ ┌───────────────────────┐
│       words           │ │ user_word_progress│ │      ai_providers     │
├───────────────────────┤ ├───────────────────┤ ├───────────────────────┤
│ id (PK)               │ │ id (PK)           │ │ id (PK)               │
│ user_id (FK, nullable)│ │ user_id (FK)      │ │ user_id (FK)          │
│ category_id (FK)      │ │ word_id (FK)      │ │ name                  │
│ term                  │ │ status            │ │ base_url              │
│ translation           │ │ times_reviewed    │ │ api_key (encrypted)   │
│ phonetic              │ │ is_favorite       │ │ model                 │
│ audio_url             │ │ mastery_score     │ │ is_active             │
│ level                 │ │ checks_passed     │ │ created_at/updated_at │
│ sort_order            │ │ last_reviewed_at  │ └───────────────────────┘
│ ai_explanation (JSONB)│ └───────────────────┘
│ created_at            │
└───────────────────────┘
        ▲
        │
        │ (self-referential via category_id)
        │
┌───────┴──────────────────────────────────────────────────────────────────────┐
│                               categories                                     │
├──────────────────────────────────────────────────────────────────────────────┤
│ id (PK)  │ slug (UK)  │ name  │ description  │ icon  │ sort_order          │
└───────────┴────────────┴───────┴──────────────┴───────┴─────────────────────┘
```

### 3.2 Additional Tables

```
┌───────────────────────┐     ┌───────────────────────┐
│       topics          │     │     ai_usage_logs     │
├───────────────────────┤     ├───────────────────────┤
│ id (PK)               │     │ id (PK)               │
│ slug (UK)             │     │ user_id (FK)          │
│ title                 │     │ action (word|topic)   │
│ level                 │     │ model                 │
│ summary               │     │ tokens_used           │
│ content_ai (JSONB)    │     │ created_at            │
│ created_by_user_id    │     └───────────────────────┘
└───────────────────────┘
```

### 3.3 Key Design Decisions

| Decision                                 | Rationale                                                                                 |
| ---------------------------------------- | ----------------------------------------------------------------------------------------- |
| `words.user_id` nullable                 | `NULL` = official catalog word (visible to all); UUID = student's personal word (private) |
| `user_word_progress` separate            | Two students can have different mastery states for the same global word                   |
| `ai_explanation` + `content_ai` as JSONB | Cache-first AI: generate once, serve from DB; schema validated via Zod                    |
| `ai_providers.api_key` encrypted         | AES-256-GCM with `AI_PROVIDER_ENCRYPTION_KEY`; never returned to client                   |
| Single active provider per user          | `is_active` boolean, enforced at application level                                        |
| Additive-only Drizzle migrations         | No destructive schema changes; safe for production                                        |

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

| Method | Path                               | Auth | Rate Limit      | Description                              |
| ------ | ---------------------------------- | ---- | --------------- | ---------------------------------------- |
| GET    | `/api/health`                      | ❌   | General         | Health check + DB connectivity           |
| GET    | `/api/profile`                     | ✅   | General         | User profile (level, streak, goal)       |
| PATCH  | `/api/profile`                     | ✅   | General         | Update profile                           |
| GET    | `/api/categories`                  | ✅   | General         | Word categories                          |
| GET    | `/api/words`                       | ✅   | General         | List words (filter: category, q, scope)  |
| POST   | `/api/words`                       | ✅   | General         | Register personal word                   |
| POST   | `/api/words/complete`              | ✅   | **AI (10/min)** | AI-complete word (translation, phonetic) |
| POST   | `/api/words/:id/explain`           | ✅   | **AI (10/min)** | Cached AI explanation                    |
| POST   | `/api/words/:id/check`             | ✅   | General         | Record local check (Phase A)             |
| POST   | `/api/words/:id/progress`          | ✅   | General         | Replace check set (session complete)     |
| POST   | `/api/words/:id/practice-sentence` | ✅   | **AI (10/min)** | Random sentence with word                |
| POST   | `/api/words/:id/practice-chat`     | ✅   | **AI (10/min)** | Phase B: Mistral chat validation         |
| GET    | `/api/topics`                      | ✅   | General         | Topic titles only                        |
| GET    | `/api/topics/:slug`                | ✅   | General         | Topic + cached explanation               |
| POST   | `/api/media`                       | ✅   | General (12 MB) | Upload audio/image → Neon Object Storage |
| GET    | `/api/providers`                   | ✅   | General         | List user's AI providers                 |
| POST   | `/api/providers`                   | ✅   | General         | Add provider (first = active)            |
| PATCH  | `/api/providers/:id`               | ✅   | General         | Update provider                          |
| POST   | `/api/providers/:id/activate`      | ✅   | General         | Set active provider                      |
| DELETE | `/api/providers/:id`               | ✅   | General         | Remove provider                          |
| GET    | `/api/chat/stream`                 | ✅   | General         | SSE free-form tutor chat                 |

### 4.3 Error Contract

**All errors:** `{ error: string, code: string }`

| Code                        | HTTP | Meaning                                   |
| --------------------------- | ---- | ----------------------------------------- |
| `UNAUTHORIZED`              | 401  | Missing/invalid Clerk JWT                 |
| `NO_CLERK`                  | 503  | `CLERK_SECRET_KEY` not configured         |
| `NOT_FOUND`                 | 404  | Resource not found / not accessible       |
| `WORD_EXISTS`               | 409  | Duplicate personal word                   |
| `UNKNOWN_CATEGORY`          | 400  | Invalid category ID                       |
| `AI_NOT_CONFIGURED`         | 503  | No `MISTRAL_API_KEY` and no user provider |
| `ENCRYPTION_NOT_CONFIGURED` | 503  | `AI_PROVIDER_ENCRYPTION_KEY` missing      |
| `AI_FAILED`                 | 502  | Model error / schema validation failed    |
| `BODY_TOO_LARGE`            | 413  | Upload > 12 MB                            |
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
│  Streaming Text Mode (free-form tutor chat)                       │
│  • No JSON mode — prose deltas via SSE                            │
│  • Same dual-backend support                                      │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

### 5.2 AI Actions & Caching Strategy

| Action            | Endpoint                            | Cache                                | Model          | Tokens Logged |
| ----------------- | ----------------------------------- | ------------------------------------ | -------------- | ------------- |
| Word Explanation  | `POST /words/:id/explain`           | **Neon `ai_explanation`** (per-word) | Mistral / User | ✅            |
| Topic Explanation | `GET /topics/:slug`                 | **Neon `content_ai`** (per-topic)    | Mistral / User | ✅            |
| Word Completion   | `POST /words/complete`              | ❌ (dialog helper)                   | Mistral / User | ✅            |
| Practice Chat     | `POST /words/:id/practice-chat`     | ❌ (ephemeral)                       | Mistral / User | ✅            |
| Practice Sentence | `POST /words/:id/practice-sentence` | ❌ (fresh each time)                 | Mistral / User | ✅            |
| Meaning Check     | `validateMeaning`                   | ❌                                   | Mistral / User | ✅            |
| Random Topic      | `generateRandomTopic`               | ❌                                   | Mistral / User | ✅            |
| Free-form Chat    | `GET /chat/stream` (SSE)            | ❌                                   | Mistral / User | ✅            |

**Cache-first rule:** Check Neon first → generate only on miss → persist → serve.  
**Failed generations are never cached** (prevents poisoning).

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

### 7.1 Feature-Driven Structure

```
src/features/
├── auth/              # Clerk integration, token helpers
├── words/
│   ├── components/    # WordList, WordDetailSheet, EditWordDialog, RegisterWordDialog, etc.
│   ├── hooks/         # useWords, useCheckWord, useWordExplanation
│   └── words.api.ts   # Typed API client (TanStack Query)
├── topics/
│   ├── components/    # TopicCard, TopicExplanation
│   └── topics.api.ts
├── practice/          # Practice API (speech, writing, meaning checks)
├── profile/
│   └── components/    # ProfileForm, ProviderSettings
└── chat/              # ChatPage, streaming SSE hook
```

### 7.2 Data Fetching (TanStack Query)

- **Queries:** `useWords`, `useTopics`, `useProfile`, `useCategories`
- **Mutations:** `useRegisterWord`, `useExplainWord`, `useCheckWord`, `useSetProgress`, `usePracticeChat`
- **Cache keys:** Structured per feature (`['words', query]`, `['topics']`, etc.)
- **Invalidation:** Targeted (e.g., `queryClient.invalidateQueries({ queryKey: ['words'] })`)

### 7.3 Internationalization (i18next)

- **Languages:** Spanish (default) + English
- **Namespaces:** `common`, `words`, `topics`, `study`, `profile`, `chat`, `auth`
- **Detection:** `localStorage` → `navigator.language` → fallback `es`
- **Usage:** `const { t } = useTranslation('study')`

### 7.4 Key UI Flows

#### Words Page (`/words`)

```
┌────────────────────────────────────────────────────────────┐
│ Words header: count + Register (desktop)                   │
│ Search + hide-translation eye + filters sheet (mobile)     │
├────────────────────────────────────────────────────────────┤
│ Compact list: term (+ ✓ mastered), translation, 🔊, ›      │
│   ├─ Tap row  → WordDetailSheet (bottom sheet)             │
│   │   ├─ "Explanation" → POST /words/:id/explain → cached  │
│   │   ├─ "Practice"    → /study?wordId=…                   │
│   │   ├─ "Edit"        → EditWordDialog → PATCH /words/:id │
│   │   └─ "Delete"      → confirm → DELETE /words/:id       │
│   └─ Tap 🔊   → Cloudflare TTS, without opening the sheet  │
└────────────────────────────────────────────────────────────┘
```

#### StudySheet (Phase A + B)

```
Phase A (local, free):
  1. Listening → Cloudflare TTS (Aura 2) → user types heard → compareSentences
  2. Meaning   → User types translation → Mistral validates (validateMeaning)
  3. Writing   → Prompt sentence → user types target word → exact match
  4. Speaking  → Cloudflare STT (Whisper) → user speaks → compareSentences

Phase B (AI):
  • Random sentence with word (practice-sentence)
  • User writes own sentence → Mistral validates (practice-chat)
  • Pass → credits "context" check (often completes mastery)
```

#### Topics Page (`/topics` + `/topics/:slug`)

- List: titles only (no AI generation)
- Detail: `GET /topics/:slug` → generates + caches explanation on first call

#### Chat Page (`/chat`)

- SSE streaming: `GET /api/chat/stream`
- System prompt includes user level + optional topic
- Model emits mode tag (`[EXPLICACIÓN]`, `[MEJORA]`, `[SUGERENCIA]`) parsed client-side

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
storage.uploadMedia(file, key?) → constructs public URL
       │
       ▼
Returns { key, url }
       │
       ▼
Client stores URL in word.audio_url (or other fields)
```

### 9.2 Current Limitations

- **Stub implementation:** `uploadMedia` only constructs URL; `deleteMedia` is no-op
- **No real S3 upload** — Neon Object Storage integration pending
- **URL format:** `https://${bucket}.${endpoint}/${key}`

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
GET /api/health → { status: "ok" | "degraded", db: "connected" | "not_configured" | "disconnected" }
```

- Runs `SELECT 1` against Neon
- Returns 503 if DB disconnected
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

| Variable                                | Required      | Default                 | Description                                         |
| --------------------------------------- | ------------- | ----------------------- | --------------------------------------------------- |
| `PORT`                                  | ❌            | 3000                    | API port                                            |
| `CLERK_SECRET_KEY`                      | Prod only     | —                       | Clerk secret for JWT verification                   |
| `CLERK_PUBLISHABLE_KEY`                 | ❌            | —                       | For reference                                       |
| `DATABASE_URL`                          | Prod only     | —                       | Neon PostgreSQL connection string                   |
| `MISTRAL_API_KEY`                       | ❌            | —                       | Default AI model key                                |
| `AI_PROVIDER_ENCRYPTION_KEY`            | For providers | —                       | AES-256-GCM key (64-char hex / base64 / passphrase) |
| `NEON_OBJECT_STORAGE_BUCKET`            | ❌            | —                       | Object storage bucket                               |
| `NEON_OBJECT_STORAGE_ACCESS_KEY_ID`     | ❌            | —                       | Object storage access key                           |
| `NEON_OBJECT_STORAGE_SECRET_ACCESS_KEY` | ❌            | —                       | Object storage secret                               |
| `NEON_OBJECT_STORAGE_ENDPOINT`          | ❌            | —                       | Custom endpoint (optional)                          |
| `CORS_ORIGIN`                           | ❌            | `http://localhost:5173` | Allowed web origin                                  |
| `CLOUDFLARE_ACCOUNT_ID`                 | ❌            | —                       | For TTS/STT                                         |
| `CLOUDFLARE_API_TOKEN`                  | ❌            | —                       | For TTS/STT                                         |
| `SENTRY_DSN`                            | ❌            | —                       | Sentry error tracking                               |
| `SENTRY_ENVIRONMENT`                    | ❌            | —                       | Sentry environment name                             |
| `SENTRY_TRACES_SAMPLE_RATE`             | ❌            | 0                       | Transaction sampling                                |
| `RATE_LIMIT_WINDOW_MS`                  | ❌            | 60000                   | General rate limit window                           |
| `RATE_LIMIT_MAX`                        | ❌            | 60                      | General rate limit max                              |
| `AI_RATE_LIMIT_WINDOW_MS`               | ❌            | 60000                   | AI rate limit window                                |
| `AI_RATE_LIMIT_MAX`                     | ❌            | 10                      | AI rate limit max                                   |
| `AI_CHAT_MAX_TOKENS`                    | ❌            | 250                     | Max tokens per chat turn                            |
| `AI_CHAT_HISTORY`                       | ❌            | 6                       | History turns sent to model                         |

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

- **Default working branch:** `delvelop` (note spelling)
- **Main branch:** `main`
- **Feature branches:** `feat/...`, `fix/...`, `chore/...`

### 13.3 Pre-Push Checklist

```bash
pnpm check   # Must be green (Biome + TypeScript)
```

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

```bash
# Hono + @hono/node-server adapter
# Build: tsc (noEmit) → Vercel handles bundling
```

**Env:** All API variables from §12.1

### 14.3 Database

- **Neon PostgreSQL** (managed)
- Run migrations via `drizzle-kit migrate` in CI/CD or manually

### 14.4 Object Storage

- **Neon Object Storage** (configure bucket + credentials)
- Current stub implementation — replace with real upload when ready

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

| Area                    | Current State                              | Planned                             |
| ----------------------- | ------------------------------------------ | ----------------------------------- |
| **Neon Object Storage** | Stub (URL construction only)               | Real S3-compatible upload/delete    |
| **Tailwind/shadcn**     | Not installed (despite README)             | Add if design system needed         |
| **Tests**               | No test suite (Vitest configured, 0 tests) | Unit/integration tests for services |
| **Spaced Repetition**   | Basic mastery score (0-100)                | SM-2 or FSRS scheduler              |
| **Offline Support**     | None                                       | Service worker + IndexedDB          |
| **Mobile App**          | Web only                                   | React Native / Capacitor            |
| **Admin Panel**         | None                                       | Separate admin workspace            |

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
| `apps/api/src/modules/words/words.service.ts`           | Word CRUD, explanations, progress, practice           |
| `apps/api/src/modules/ai/ai.service.ts`                 | All AI generations + usage logging                    |
| `apps/api/src/modules/ai/ai.prompts.ts`                 | System prompts (Spanish teacher personas)             |
| `apps/api/src/modules/ai/ai.schemas.ts`                 | Zod schemas for AI JSON responses                     |
| `apps/api/src/modules/practice/practice.service.ts`     | Local sentence comparison (Phase A)                   |
| `apps/web/src/App.tsx`                                  | Routing + auth guard                                  |
| `apps/web/src/main.tsx`                                 | Providers: Clerk, TanStack Query, Theme, i18n, Sentry |
| `apps/web/src/features/words/components/StudySheet.tsx` | Phase A + B study flow                                |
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
| **Phase A**        | Four free local checks (listening, meaning, writing, speaking) |
| **Phase B**        | AI-powered practice chat with Mistral validation               |
| **SSE**            | Server-Sent Events (streaming chat)                            |
| **TanStack Query** | Server state management (caching, mutations)                   |
| **Turborepo**      | Monorepo build orchestration                                   |

---

_Generated from codebase inspection. Update when architecture changes._
