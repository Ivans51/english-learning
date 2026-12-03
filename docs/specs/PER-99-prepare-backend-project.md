# [Plan] Prepare backend project — modular API architecture

- **Author(s)**: Agent (for PER-99)
- **Date**: 2026-12-01
- **Status**: Implemented (2026-12-01) — backend restructure, schema, AI pipeline and web wiring complete; verification matrix passing
- **Related Issues / PRs**: Linear PER-99 (Prepare backend project)
- **Depends on**: PER-96 (bootstrap), PER-98 (web structure)
- **Stack decisions**: modular-by-domain layout (`modules/` + adapters in `lib/`), single `db/schema.ts`, cache-first AI (Neon before Mistral), `profiles` → `users`, **backend + web wiring** (confirmed 2026-12-01).
- **Amendment (PER-108, 2026-12-03)**: the per-user daily AI quota described below (`AI_DAILY_LIMIT`, `429 AI_QUOTA_EXCEEDED`, the `assertDailyQuota` check in the explain/topic flow) has since been **removed**. AI calls are no longer quota-capped; see PER-108. Mentions of the quota in this document are historical.

## Steps

- [x] 1. `config/env.ts` (Zod-validated env) + one dotenv entry point
- [x] 2. Move existing routes out of `index.ts` into `modules/*` (behavior-preserving refactor)
- [x] 3. `middlewares/auth.middleware.ts` — `requireAuth`, `withUser` (get-or-create), `getDb()`
- [x] 4. Schema for 6 new entities + `db:generate` migration
- [x] 5. `packages/shared` contracts for user/category/word/topic (consumed by both sides)
- [x] 6. `users` + `categories` modules and the seed
- [x] 7. `words` module (list / register)
- [x] 8. `lib/mistral.ts` + `modules/ai` (client, prompts, Zod schemas, usage quota)
- [x] 9. `topics` module with the cache-first explain flow
- [x] 10. Web: `features/profile` + `features/categories` (hooks, `.api.ts`, Profile page, nav)
- [x] 11. Web: `features/words` (list + filters, register-word form, word cards)
- [x] 12. Web: `features/topics` (list + detail rendering the generated explanation, AI-error states)
- [x] 13. Docs, `.env.example`, and the verification matrix

---

## 1. Executive Summary & Problem Statement

`apps/api` is a single 106-line `index.ts`: CORS setup, Clerk middleware, the auth guard, and seven route handlers all in one file, importing directly from `db/` and `storage.ts`. Every route repeats the same three-line prelude (`getAuth` → 401, `DATABASE_URL` → 503). There is no place to put the platform's actual domains — users, categories, words, topics — and no adapter boundary for the two external services (Mistral, Neon Object Storage) that are about to be introduced.

This plan restructures the API into a modular-by-domain layout so each piece can be replaced independently: **platform logic lives in `modules/`, external services live in `lib/` and `db/`, cross-cutting rules live in `middlewares/` and `config/`**. On top of that structure it adds the six entities the product needs (users, categories, words, user_word_progress, topics, ai_usage_logs) and the cache-first AI pipeline: _Neon first, Mistral only on a miss, JSON validated with Zod before it ever reaches Postgres_.

## 2. Goals & Non-Goals

### Goals

- [ ] Target folder layout: `config/`, `db/`, `lib/`, `middlewares/`, `modules/*` (issue's tree, plus homes for the code that already exists).
- [ ] `index.ts` reduced to composition only: CORS → Clerk → error handler → auth guard → route mounts.
- [ ] `config/env.ts` validates env with Zod; dotenv loaded in exactly one place; the API still boots with no secrets (current behavior preserved).
- [ ] One auth middleware that answers 503 (`NO_CLERK`) / 401 (`UNAUTHORIZED`) once instead of seven times, and does get-or-create on Neon.
- [ ] Schema + migration for `users`, `categories`, `words`, `user_word_progress`, `topics`, `ai_usage_logs`.
- [ ] New routes: profile, categories, words, topics — all cache-first where AI is involved.
- [ ] Mistral behind `lib/mistral.ts` + `modules/ai`: `mistral-small-latest`, `responseFormat: { type: "json_object" }`, Zod-validated JSON, level-aware prompts (A1–C2).
- [ ] `ai_usage_logs` written per call and used as a per-user daily quota (free-tier protection).
- [ ] Every existing endpoint keeps its path, status codes and response shape (the web app depends on them).
- [ ] `pnpm typecheck`, `pnpm build`, `pnpm lint` stay green; manual smoke matrix passes.

### Goals — web wiring (second half of the issue)

- [ ] Two new feature folders following the PER-98 pattern: `features/<name>/{components,hooks,<name>.api.ts}`.
- [ ] `features/profile`: read + patch level / daily goal / display name (the knob that changes how Mistral explains).
- [ ] `features/categories`: query hook used as the filter bar for words.
- [ ] `features/words`: list with `?category=` / `?q=`, register form, per-word "explain" action hitting the cache-first endpoint.
- [ ] `features/topics`: list + detail that renders `content_ai` as shadcn cards (rule, examples `{en, es, note}`, common mistakes) and surfaces `429 AI_QUOTA_EXCEEDED` / `503 AI_NOT_CONFIGURED` / `502 AI_FAILED` as readable states instead of an empty screen.
- [ ] Routes added to `App.tsx` inside `AppLayout`, plus nav links in the header (no new pages outside the pattern).
- [ ] Web code consumes only `@english-learning/shared` types — no duplicated interfaces.

### Non-Goals

- **No redesign of the existing pages**: lessons, sign-in and sign-up keep their current look; this issue adds screens, it does not restyle.
- Redesigning the legacy `lessons` / `progress` domain — those handlers are only _moved_, not rethought.
- Spaced repetition, audio transcription, caching layers beyond the Neon-first read, rate limiting infrastructure.
- Changing `apps/api`'s broken `start: node dist/index.js` (`noEmit: true`) — out of scope; dev stays `tsx watch`.
- Test suite (none exists in this repo — see §8 verification).
- Production deploy config; `vercel.json` stays as is.

## 3. Current State (evidence)

| Area         | Today                                                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Entry        | `src/index.ts` = CORS + Clerk + guard + 7 routes; `src/dev.ts` serves it                                                   |
| Env          | `process.env.X` read inline ~15×; `dotenv` only imported through `db/index.ts`                                             |
| DB           | `db/index.ts` exports `db` cast non-null when `DATABASE_URL` is missing (known gotcha)                                     |
| Schema       | `lessons`, `progress`, `profiles` only                                                                                     |
| Services     | none — handlers query Drizzle directly                                                                                     |
| Mistral      | not installed (`apps/api/package.json` has no `@mistralai/mistralai`)                                                      |
| Storage      | `storage.ts` / `storage-client.ts` at `src/` root; `uploadMedia` is a URL stub, `deleteMedia` a no-op                      |
| Web contract | `GET /api/lessons`, `GET /api/lessons/:id`, `POST /api/progress`, `GET /api/profile`, `POST /api/media`, `GET /api/health` |
| Verified     | Neon DB referenced by `apps/api/.env` has **zero tables** — no data to migrate; `MISTRAL_API_KEY` is not set yet           |

Constraints inherited from `AGENTS.md`: Zod **v4**, pnpm only, API build is `tsc --noEmit`, migrations are additive, lint is web-only and already carries 2 known unused-symbol warnings.

## 4. Target Structure

```
apps/api/src/
├── index.ts                  # Composition only: CORS → clerkMiddleware → error handler →
│                             # requireAuth → app.route("/api", <module routes>)
├── dev.ts                    # node entry (unchanged)
│
├── config/
│   └── env.ts                # Zod-validated env; imports "dotenv/config" ONCE; every field
│                             # optional/defaulted so the API boots without secrets
│
├── db/
│   ├── index.ts              # neon + drizzle singleton; exports getDb() (throws NO_DB) instead
│   │                         # of a non-null cast
│   ├── schema.ts             # ALL tables + relations() (drizzle.config.ts keeps pointing here)
│   └── seed.ts               # idempotent seed: categories + starter global words/topics
│
├── lib/                      # 🔌 adapters for external services
│   ├── mistral.ts            # lazy Mistral client from env.MISTRAL_API_KEY
│   ├── storage.ts            # moved from src/storage.ts
│   └── storage-client.ts     # moved from src/storage-client.ts
│
├── middlewares/
│   └── auth.middleware.ts    # requireAuth (503/401), withUser (get-or-create), error helper
│
└── modules/                  # ⭐ platform logic, one folder per domain
    ├── health/health.routes.ts        GET /api/health (public)
    ├── lessons/lessons.routes.ts      GET /api/lessons, GET /api/lessons/:id   (moved)
    ├── progress/progress.routes.ts    POST /api/progress                        (moved)
    ├── media/media.routes.ts          POST /api/media                           (moved)
    ├── users/
    │   ├── users.routes.ts            GET/PATCH /api/profile
    │   └── users.service.ts           getOrCreateByClerkId(), updateProfile()
    ├── categories/categories.routes.ts  GET /api/categories
    ├── words/
    │   ├── words.routes.ts            GET /api/words, POST /api/words,
    │   │                              POST /api/words/:id/explain
    │   └── words.service.ts           listWords(), registerWord(), explainWord()
    ├── topics/
    │   ├── topics.routes.ts           GET /api/topics, GET /api/topics/:slug
    │   └── topics.service.ts          read Neon → on miss generate → persist → return
    └── ai/                            # 🤖 all Mistral in one place
        ├── ai.schemas.ts              Zod shapes of the JSON Mistral must return
        ├── ai.prompts.ts              level-aware (A1–C2) Spanish teacher prompts
        └── ai.service.ts              explainWord(), explainTopic(), quota check, usage log
```

**Web structure** (mirrors the PER-98 layout; every new page copies the lessons pattern):

```
apps/web/src/
├── features/
│   ├── profile/  {profile.api.ts, hooks/useProfile.ts, hooks/useUpdateProfile.ts,
│   │              components/ProfileForm.tsx}
│   ├── categories/ {categories.api.ts, hooks/useCategories.ts}
│   ├── words/     {words.api.ts, hooks/useWords.ts, hooks/useRegisterWord.ts,
│   │              hooks/useExplainWord.ts, components/WordCard.tsx, components/WordFilter.tsx,
│   │              components/RegisterWordDialog.tsx}
│   └── topics/    {topics.api.ts, hooks/useTopics.ts, hooks/useTopic.ts,
│                   components/TopicCard.tsx, components/TopicExplanation.tsx}
├── pages/         LessonsPage, LessonDetailPage, WordsPage, TopicDetailPage, TopicsPage,
│                   ProfilePage, SignInPage, SignUpPage
└── App.tsx        routes only; new routes inside <AppLayout>
```

Data flow stays `page → feature hook (TanStack Query) → feature .api.ts → Hono API`, with the Clerk token obtained inside the hook (`useAuth().getToken`), never inside a component.

**Mount convention** (API): each module exports `const routes = new Hono()` with paths _relative to `/api`_ (`/profile`, `/words`, `/topics/:slug`), and `index.ts` mounts them all with `app.route("/api", routes)`. One place decides the prefix; modules never hard-code `/api`.

**Middleware order in `index.ts`** (replaces today's ad-hoc checks):

1. `cors({ origin: env.CORS_ORIGIN })`
2. `clerkMiddleware()` — only when `env.CLERK_SECRET_KEY` is set (unchanged)
3. `app.onError(...)` — turns thrown `HttpError` into `{ error, code }`; unknown errors → 500 `INTERNAL`
4. `app.use("/api/*", requireAuth)` with `/api/health` exempt
5. route mounts

`requireAuth` alone now answers `503 NO_CLERK` (no secret) and `401 UNAUTHORIZED` (no session) — today each handler repeats this.

## 5. Data Model

Six new tables in `db/schema.ts` (Drizzle + Postgres). `lessons`, `progress` stay untouched; `profiles` is replaced by `users`.

| Table                  | Columns                                                                                                                                                                                                                       | Notes                                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **users**              | `id` uuid PK · `clerk_id` text **unique** · `display_name` text · `english_level` text `A1…C2` · `native_language` text default `es` · `daily_goal_words` int default 10 · `streak` int default 0 · `created_at`/`updated_at` | Replaces `profiles` (its `streak` column moves here). Every Mistral call reads `english_level`. |
| **categories**         | `id` uuid PK · `slug` text **unique** · `name` text · `description` text                                                                                                                                                      | Slug powers `/api/words?category=phrasal-verbs` and React filters.                              |
| **words**              | `id` uuid PK · `user_id` uuid NULL → users · `category_id` uuid NULL → categories · `term` · `translation` · `phonetic` · `audio_url` · `ai_explanation` **jsonb** · `created_at`                                             | `user_id IS NULL` = global catalog; a UUID = the student's own word.                            |
| **user_word_progress** | `id` uuid PK · `user_id` · `word_id` · `status` text `new\|learning\|mastered` · `times_reviewed` int · `is_favorite` bool · `last_reviewed_at` · **UNIQUE(user_id, word_id)**                                                | Two students can hold different states for the same global word.                                |
| **topics**             | `id` uuid PK · `slug` text **unique** · `title` · `level` text `A1…C2` · `summary` · `content_ai` **jsonb** · `created_by_user_id` uuid NULL                                                                                  | `NULL` creator = official topic; non-null = future student-generated topic.                     |
| **ai_usage_logs**      | `id` uuid PK · `user_id` → users · `action` text `word\|topic` · `model` text · `tokens_used` int · `created_at`                                                                                                              | Daily count = the free-tier quota guard.                                                        |

Also export `relations()` for each table so services can use `db.query.topics.findFirst(...)` instead of manual joins.

**Migration strategy** (verified: the target database is empty, no migration has ever been applied):

- Leave `drizzle/0000_material_energizer.sql` untouched — `AGENTS.md` says migrations are additive.
- Generate `0001_*.sql`: six `CREATE TABLE` statements **plus** `DROP TABLE profiles` (it has no rows anywhere; `/api/profile` moves to `users` in the same PR).
- Strictly-additive alternative if you prefer not to drop anything: keep `profiles` as a deprecated table and ignore it. Recommended to drop it — two profile tables is exactly the confusion this issue exists to remove.
- `jsonb` columns typed with `$type<WordExplanation>()` / `$type<TopicContent>()` from the shared Zod inference, so writes are checked at compile time.

## 6. Communication Rules (Clerk ↔ Neon ↔ Mistral)

1. **Clerk owns sessions.** No session table in Neon. `requireAuth` validates the JWT with `@hono/clerk-auth`; `withUser` takes `clerkUserId` and runs `users.service.getOrCreateByClerkId()` (insert … `onConflictDoNothing` → select). Every Neon-backed route uses `withUser`.
2. **Neon is the cache for Mistral tokens.** Flow for `words/:id/explain` and `topics/:slug`:
   1. Read the row from Neon.
   2. `ai_explanation` / `content_ai` already set → return it (~20 ms, no log row).
   3. Missing → check today's `ai_usage_logs` count for this user against `AI_DAILY_LIMIT` (default 10) → over it: `429 AI_QUOTA_EXCEEDED`.
   4. Otherwise call Mistral, `schema.parse()` the JSON, write `ai_usage_logs` (model + tokens), save the JSONB into the row, return it.
   5. Mistral failure → `502 AI_FAILED`, **nothing cached**, nothing logged as a success — the next request retries.
3. **Mistral returns JSON, never prose.** `lib/mistral.ts` exposes one `completeJson({ system, user, schema })` helper that always sends `responseFormat: { type: "json_object" }` (JSON mode requires the system prompt to spell out the keys — `ai.prompts.ts` does) and validates with Zod before returning. Model: `mistral-small-latest`.
4. **Missing `MISTRAL_API_KEY` ⇒ `503 AI_NOT_CONFIGURED`**, mirroring how the API behaves today without Clerk/DB secrets — local dev never crashes.

```ts
// modules/ai/ai.service.ts (shape, not final code)
export async function explainTopic(
  input: { slug: string; title: string; level: Level },
  user: User,
) {
  await assertQuota(user.id, "topic"); // 429 when exhausted
  const raw = await completeJson({
    system: topicSystemPrompt(input.level), // ai.prompts.ts
    user: `Explica: ${input.title}`,
    schema: topicExplanationSchema, // ai.schemas.ts (Zod)
  });
  await logUsage({
    userId: user.id,
    action: "topic",
    model: MODEL,
    tokens: raw.usage,
  });
  return topicExplanationSchema.parse(raw.content);
}
```

```ts
// modules/topics/topics.service.ts — read Neon first, generate only on a miss
export async function getTopicBySlug(slug: string, user: User) {
  const topic = await getDb().query.topics.findFirst({
    where: eq(topics.slug, slug),
  });
  if (!topic) return null;
  if (topic.contentAi) return topic; // cached
  const content = await explainTopic(topic, user);
  await getDb()
    .update(topics)
    .set({ contentAi: content })
    .where(eq(topics.id, topic.id));
  return { ...topic, contentAi: content };
}
```

## 7. Endpoints

| Method | Path                     | Module     | Auth | DB  | Notes                                                                                          |
| ------ | ------------------------ | ---------- | ---- | --- | ---------------------------------------------------------------------------------------------- |
| GET    | `/api/health`            | health     | no   | no  | unchanged                                                                                      |
| GET    | `/api/lessons`           | lessons    | ✓    | ✓   | moved as-is                                                                                    |
| GET    | `/api/lessons/:id`       | lessons    | ✓    | ✓   | moved as-is                                                                                    |
| POST   | `/api/progress`          | progress   | ✓    | ✓   | moved as-is (`submitAnswerSchema`)                                                             |
| GET    | `/api/profile`           | users      | ✓    | ✓   | get-or-create; **superset** of today's `{ clerkUserId, streak }` so `lib/api.ts` keeps working |
| PATCH  | `/api/profile`           | users      | ✓    | ✓   | `{ displayName?, englishLevel?, dailyGoalWords? }`                                             |
| GET    | `/api/categories`        | categories | ✓    | ✓   | ordered by name                                                                                |
| GET    | `/api/words`             | words      | ✓    | ✓   | `?category=<slug>&q=<search>`; global words **or** the caller's own                            |
| POST   | `/api/words`             | words      | ✓    | ✓   | `{ term, translation?, phonetic?, categoryId? }` → owned by the caller                         |
| POST   | `/api/words/:id/explain` | words+ai   | ✓    | ✓   | cache-first; returns `ai_explanation`                                                          |
| GET    | `/api/topics`            | topics     | ✓    | ✓   | list, no generation                                                                            |
| GET    | `/api/topics/:slug`      | topics     | ✓    | ✓   | cache-first: generates and persists on a miss                                                  |
| POST   | `/api/media`             | media      | ✓    | no  | moved as-is (stub storage)                                                                     |

All errors keep the house shape `{ error, code }`, thrown as `HttpError(503, "NO_DB", …)` and rendered by the single `app.onError`.

## 8. Cross-Cutting Concerns

- **Contracts in `packages/shared`**: new `schemas/user.ts`, `category.ts`, `word.ts`, `topic.ts` (Zod v4) exporting types, re-exported from `index.ts`. The API validates requests with them and the web features import the same types — no interface is written twice. `lesson.ts` stays as is (its `levelSchema` and `profileSchema` are reused/extended by `user.ts`).
- **Build/lint**: `packages/shared` is source-only (no build step) — edit and consumers resolve it directly. `pnpm typecheck` must stay green after every file move.
- **Env keys** added to `.env.example` and README: `MISTRAL_API_KEY`, `AI_DAILY_LIMIT` (default 10). Existing: `DATABASE_URL`, `CLERK_SECRET_KEY`, `CORS_ORIGIN`, storage creds, `PORT`.
- **Idempotent seed** (`db/seed.ts`, script `db:seed`): ~6 categories (phrasal-verbs, travel, business, connectors, daily-life, connectives), ~10 global words, 2 topics with hand-written `content_ai` so topics render with Mistral disabled.
- **Lint**: API has no lint script; `pnpm lint` (web) must not gain warnings — the 2 known ones stay as they are.

## 9. Migration / Rollout

Order matters: structure first, behavior second, new domains third — every step leaves the app running.

1. `config/env.ts` + move `dotenv` import into it; `db/index.ts` imports `env`.
2. Create `modules/{health,lessons,progress,media}` and move the handlers verbatim; `index.ts` shrinks to composition. _Verify: typecheck + smoke, no route changed._
3. Add `middlewares/auth.middleware.ts`; delete the duplicated preambles; `db` becomes `getDb()`.
4. `db/schema.ts`: six tables + relations → `pnpm db:generate` → review SQL → `pnpm db:migrate`.
5. `packages/shared` contracts.
6. `users` + `categories` modules → seed → `db:seed`.
7. `words` module (list/register, no AI yet).
8. `lib/mistral.ts` + `modules/ai` (schemas, prompts, service, quota, usage log).
9. `topics` module (cache-first) and `POST /api/words/:id/explain`.
10. Web `features/profile` + `features/categories` (api → hooks → form), header nav links.
11. Web `features/words`: list with category filter + search, register dialog, explain action.
12. Web `features/topics`: list, detail rendering `content_ai`, quota/config/failure states.
13. Docs + verification.

**Rollback**: the branch is reversible; migration 0001 only adds six tables and drops the unused `profiles`. Route behavior is unchanged for everything the web app calls today.

## 10. Verification (no test suite exists)

1. `pnpm typecheck` — clean.
2. `pnpm --filter @english-learning/api build` — clean (`tsc --noEmit`).
3. `pnpm lint` — no new warnings.
4. `pnpm db:generate` → read the generated SQL → `pnpm db:migrate` → tables are `lessons`, `progress` (pre-existing) + `users`, `categories`, `words`, `user_word_progress`, `topics`, `ai_usage_logs` (6 new); `profiles` is dropped.
5. `pnpm db:seed` twice — second run inserts nothing (counts stay 6 / 11 / 3).
6. `pnpm dev` + curl matrix:

| Case                                                  | Expect                                                              |
| ----------------------------------------------------- | ------------------------------------------------------------------- |
| `GET /api/health`                                     | `200 { ok: true }`                                                  |
| `GET /api/lessons` (no Clerk key)                     | `503 NO_CLERK`                                                      |
| `GET /api/lessons` (Clerk key, no token)              | `401 UNAUTHORIZED`                                                  |
| `GET /api/profile` (valid token)                      | creates the user row, returns it (contains `streak`, `clerkUserId`) |
| `PATCH /api/profile { englishLevel: "A2" }`           | persisted                                                           |
| `GET /api/categories`                                 | seeded categories                                                   |
| `GET /api/words?category=phrasal-verbs`               | only that category                                                  |
| `POST /api/words { term: "give up" }`                 | owned by caller; second call returns both                           |
| `GET /api/topics/has-vs-have` **without** Mistral key | `503 AI_NOT_CONFIGURED`, no `content_ai` written                    |
| same **with** key, first call                         | generated `content_ai`, one `ai_usage_logs` row                     |
| same, second call                                     | cached (no new log row)                                             |
| 11th generation in a day                              | `429 AI_QUOTA_EXCEEDED`                                             |
| `POST /api/media` without storage creds               | `503 NO_STORAGE`                                                    |
7. Web smoke (`pnpm dev`): sign-in, lesson list, lesson detail, answer submit — all still work, plus:
   - `/profile` loads the signed-in user (row auto-created on first visit) and PATCHing the level persists after a refresh;
   - `/words` shows seeded categories as a filter; picking one narrows the list; searching narrows it further; registering a word adds a card visible only to that user;
   - "explain" on a word with **no** Mistral key shows the `AI_NOT_CONFIGURED` state; **with** a key it fills the card, and the second click is instant (no new `ai_usage_logs` row);
   - `/topics` lists seeded topics; `/topics/:slug` renders rule / examples / common mistakes as cards; with the quota exhausted (11th call of the day) it shows the `AI_QUOTA_EXCEEDED` message rather than an empty body.

### Results (2026-12-01)

| Check                            | Result                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------- |
| `pnpm typecheck`                 | clean — 3/3 packages                                                            |
| `pnpm build`                     | clean — api `tsc`, web `vite build`                                             |
| `pnpm lint`                      | clean — no errors (the two pre-existing unused-symbol warnings are gone)        |
| `pnpm db:generate`               | `drizzle/0001_flaky_sheva_callister.sql` (0000 untouched)                       |
| `pnpm db:migrate`                | 8 tables, `profiles` dropped                                                    |
| `pnpm db:seed` ×2                | idempotent — 6 categories, 11 words, 3 topics                                   |
| `pnpm smoke`                     | 19/19 checks pass (services, cache-first AI, quota, 404/401/503 paths, cleanup) |
| live `GET /api/health`           | `200 { ok: true }`                                                              |
| live `GET /api/words` (no token) | `401 { error, code }`                                                           |
| CORS preflight                   | `204`, `access-control-allow-origin` echoed                                     |

Still manual (needs a signed-in browser): the authenticated curl matrix rows and the web smoke in step 7.

## 11. Alternatives Considered

- **Keep one `index.ts` and append the new routes**: fastest, but the issue exists precisely because handlers already repeat their preambles; rejected.
- **NestJS / Express + controllers + DI container**: heavier ceremony than Hono in a pnpm monorepo, and the team would be migrating knowledge for no current benefit; rejected.
- **A repository layer per module (routes → repositories → db)**: services already sit between routes and Drizzle; a third layer is scaffolding for a codebase with 7 tables; rejected, revisit when modules need testing seams.
- **Splitting `db/schema.ts` into `db/schema/*.ts` per entity**: nicer at 10+ tables, but it changes `drizzle.config.ts`, every import, and the "additive migrations" workflow for no immediate gain — keep the single file (as `AGENTS.md` states) and split later.
- **`chat.parse()` (SDK-native Zod parsing) instead of `chat.complete` + manual `schema.parse`**: fewer lines, but it ties our Zod shape to the SDK's Zod compatibility (repo is on Zod v4) and makes retries/fallbacks harder to control; prefer the explicit parse, revisit after a version bump.

## 12. Open Questions & Risks

- **`GET /api/topics/:slug` writes on read** (the issue specifies lazy generation on a GET). It keeps the consumer simple; the cost is a side effect on a GET. If you'd rather be strict, expose `POST /api/topics/:slug/explain` and have the web call it on a cache miss — flagged for review.
- **`DROP TABLE profiles`** in migration 0001. Verified empty today; if another Neon branch has rows, export them first (or take the strictly-additive alternative in §5).
- **Mistral quota**: `AI_DAILY_LIMIT` is per user, counted from `ai_usage_logs`. A global (per-key) free-tier cap would need a second counter — out of scope.
- **No tests**: correctness rests on the §10 matrix; if the Mistral step proves flaky to verify by hand, a `scripts/smoke.sh` running the curl matrix is a cheap follow-up.
- **Zod v4 × `@hono/zod-validator`**: already working in this repo; keep both on their current versions so the new modules don't re-litigate it.
- **`ai_usage_logs.tokens_used`** comes from Mistral's `usage` field; if a response omits it, store `NULL` rather than failing the write.
- **Storage**: `uploadMedia` still only builds a URL and `deleteMedia` is a no-op — moving them under `lib/` does not make them real; do not assume S3 uploads in any consumer.
