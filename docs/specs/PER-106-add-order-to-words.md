# [Plan] Add order to words — default catalog with categories (PER-106)

- **Author(s)**: Agent (for PER-106)
- **Date**: 2026-12-01
- **Status**: Implemented (2026-12-01)
- **Related Issues / PRs**: Linear PER-106 (Add order to words)
- **Depends on**: PER-99 (backend project), PER-98 (web structure), PER-104 (tests)
- **Stack decisions**: additive migration; `db/schema.ts` stays the single schema file; shared Zod v4 contracts; idempotent seed split into `db/seeds/`.

## Steps

- [ ] 1. Schema: add `icon`, `sort_order` to `categories`; add `level`, `sort_order` to `words`; partial unique index on global words.
- [ ] 2. Shared contracts: `Category` (+icon, sortOrder, wordCount), `Word` (+level, sortOrder, progress), `WordsQuery` (+scope, page, limit).
- [ ] 3. Seeds: split into `apps/api/src/db/seeds/` (categories.json + per-category JSON), refactor `seed.ts` (upsert categories, insert words `onConflictDoNothing`).
- [ ] 4. `categories` route: order by `sort_order`, include `word_count`.
- [ ] 5. `words` service: scope filter (all/official/mine), search, pagination, progress LEFT JOIN, ordering by category/word sort_order.
- [ ] 6. Web: scope selector, level badge, progress state, audio via Web Speech API, global vs personal permissions in `WordCard`.
- [ ] 7. Migration + seed + verification matrix.

---

## 1. Executive Summary & Problem Statement

Today the catalog is a single hand-written array in `seed.ts` (6 categories, 11 words) with no explicit ordering, no `level`, no `icon`, and no per-student progress attached to word reads. Categories are sorted alphabetically in the API; words are sorted alphabetically by `term`. There is no way to curate the order in which a learner sees words, no "official vs mine" scope, and no anti-duplicate guard for global words (a re-seed could duplicate if the term casing differs, and there is no DB-level guarantee).

This plan adds **order** to both `categories` and `words`, splits seed data out of code into reviewable JSON, makes the seed idempotent and safe, exposes `scope`/search/pagination on `GET /api/words`, attaches each student's progress via a LEFT JOIN, and updates the web to honor the curated order, level, scope and global/personal permissions.

## 2. Goals & Non-Goals

### Goals

- [ ] `categories` gains `icon` (text) and `sort_order` (int, default 0); `words` gains `level` (text, nullable A1..C2) and `sort_order` (int, default 0).
- [ ] A partial unique index guarantees no duplicate global words per `(category_id, term)` (`user_id IS NULL`).
- [ ] Seed data lives in `apps/api/src/db/seeds/` as JSON, separate from logic.
- [ ] `seed.ts` upserts categories (on conflict over `slug`) and inserts words with `onConflictDoNothing`.
- [ ] `GET /api/categories` returns rows ordered by `sort_order` (then name), each with a `word_count`.
- [ ] `GET /api/words` accepts `?category`, `?scope=all|official|mine`, `?q`, `?page`, `?limit`; filters correctly; attaches the caller's `user_word_progress`.
- [ ] Results are ordered by category `sort_order`, then word `sort_order`, then `term`.
- [ ] Web: scope selector, level badge, progress state (mastered/learning/favorite), audio via Web Speech API, global vs personal permissions in `WordCard`.
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:seed` (×2) green.

### Non-Goals

- No drag-and-drop reordering UI or admin endpoints — order is curated in seed JSON.
- No full 150-word catalog committed in this PR if not available; the seed structure + a starter set ship now, the rest is data entry.
- No changes to AI explain flow, quota, or topics.
- No pagination response envelope change — still a JSON array (page/limit only slice it).

## 3. Current State (evidence)

| Area           | Today                                                                                                                                                                                                          |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schema         | `categories`: id, slug, name, description. `words`: id, userId, categoryId, term, translation, phonetic, audioUrl, aiExplanation, createdAt. No order, level, or icon.                                         |
| Seed           | Single `seed.ts` with `CATEGORY_SEED` (6) and `WORD_SEED` (11); categories inserted with `onConflictDoNothing` (so renames/sort changes never apply); words deduped by in-memory term set (not DB-guaranteed). |
| API categories | `GET /api/categories` orders by `name` asc; no count.                                                                                                                                                          |
| API words      | `GET /api/words` filters by `category`/`q`, global-or-own, orders by `term` asc; no scope, page, level, progress.                                                                                              |
| Shared         | `categorySchema` has no icon/sortOrder/wordCount; `wordSchema` has no level/sortOrder/progress; `wordsQuerySchema` has no scope/page/limit.                                                                    |
| Web            | `WordFilter` chips from categories (sorted as returned); `WordCard` shows term/translation/phonetic/explanation; no level, progress, audio, or global/personal affordances; `useWords` only category+q.        |

## 4. Target Schema (additive)

```ts
// categories
export const categories = pgTable("categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  icon: text("icon"), // emoji or lucide name, e.g. "🔢" / "sparkles"
  sortOrder: integer("sort_order").notNull().default(0),
});

// words
export const words = pgTable(
  "words",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id),
    categoryId: uuid("category_id").references(() => categories.id),
    term: text("term").notNull(),
    translation: text("translation"),
    phonetic: text("phonetic"),
    audioUrl: text("audio_url"),
    level: text("level"), // A1..C2, nullable
    sortOrder: integer("sort_order").notNull().default(0),
    aiExplanation: jsonb("ai_explanation").$type<WordExplanation | null>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    // Anti-duplicate guard for the official catalog only.
    uniqueIndex("words_global_category_term_unique")
      .on(table.categoryId, table.term)
      .where(sql`${table.userId} IS NULL`),
  ],
);
```

`topics` and the rest stay untouched. Migration is additive (`0002_*.sql`).

## 5. Shared Contracts

```ts
// category.ts
export const categorySchema = z.object({
  id: z.string().uuid(),
  slug: z.string().min(1).max(80),
  name: z.string().min(1).max(120),
  description: z.string().nullable(),
  icon: z.string().nullable(),
  sortOrder: z.number().int(),
  wordCount: z.number().int().optional(), // only populated by GET /api/categories
});

// word.ts
export const wordSchema = z.object({
  id: z.string().uuid(),
  term: z.string(),
  translation: z.string().nullable(),
  phonetic: z.string().nullable(),
  audioUrl: z.string().nullable(),
  categoryId: z.string().uuid().nullable(),
  category: categorySchema.nullable(),
  userId: z.string().uuid().nullable(),
  level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]).nullable(),
  sortOrder: z.number().int(),
  progress: z
    .object({
      status: z.enum(["new", "learning", "mastered"]),
      isFavorite: z.boolean(),
    })
    .nullable(),
  aiExplanation: wordExplanationSchema.nullable(),
  createdAt: z.string(),
});

// wordsQuerySchema
export const wordsQuerySchema = z.object({
  category: z.string().trim().min(1).max(80).optional(),
  q: z.string().trim().min(1).max(80).optional(),
  scope: z.enum(["all", "official", "mine"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
```

`Word` is `z.infer<typeof wordSchema>`; `WordsQuery` becomes `z.infer<typeof wordsQuerySchema>`.

## 6. Seed Layout

```
apps/api/src/db/
├── schema.ts
├── seed.ts                 # reads JSON; upserts categories; inserts words
└── seeds/
    ├── categories.json     # slug, name, description, icon, sortOrder
    ├── numbers.json
    ├── phrasal-verbs.json
    ├── animals.json
    ├── fruits-vegetables.json
    ├── essential-verbs.json
    └── daily-expressions.json
```

`categories.json` example:

```json
[
  {
    "slug": "numbers",
    "name": "Numbers",
    "description": "One to twenty, tens, hundreds",
    "icon": "🔢",
    "sortOrder": 1
  },
  {
    "slug": "phrasal-verbs",
    "name": "Phrasal verbs",
    "description": "give up, look for…",
    "icon": "🔗",
    "sortOrder": 2
  }
]
```

Each word file is an array of `{ "term", "translation", "phonetic", "level", "sortOrder" }`. `category` is derived from the filename. `aiExplanation` stays `null` (generated on first view).

Curated catalog target (Paso 1 of the issue): 6–7 categories, 15–25 words each (~120–150 total). Starter set can ship with fewer; full data is content work.

`seed.ts` rules:

1. Upsert categories on `slug` (`onConflictDoUpdate` sets name, description, icon, sortOrder) so renames/reorders apply without breaking IDs.
2. For each category file, resolve `categoryId`, then insert words with `userId: null`, `level`, `sortOrder`, `aiExplanation: null`, using `onConflictDoNothing` (relies on the partial unique index).
3. Topics seed unchanged.
4. Print counts at the end.

## 7. Endpoints

### `GET /api/categories`

- Auth required, DB required.
- Returns categories ordered by `sort_order ASC, name ASC`, each with `word_count` (count of `words` where `category_id = categories.id`).
- Response: `Category[]` (with `wordCount`).

### `GET /api/words`

Query (validated by `wordsQuerySchema`): `category`, `q`, `scope`, `page`, `limit`.

Service logic:

1. Base visibility:
   - `scope === "official"` → `words.userId IS NULL`.
   - `scope === "mine"` → `words.userId = currentUser.id`.
   - `scope === "all"` (default) → `words.userId IS NULL OR words.userId = currentUser.id`.
2. If `category` slug provided, resolve to `categoryId` (unknown slug → `[]`).
3. If `q` provided, `ILIKE` on term/translation (escaped).
4. LEFT JOIN `categories` on `categoryId`; LEFT JOIN `user_word_progress` on `wordId` AND `userId = currentUser.id`.
5. Order by `categories.sort_order ASC NULLS LAST, words.sort_order ASC, words.term ASC`.
6. Apply `limit`/`offset` from `page`/`limit`.
7. Map to `Word`, attaching `progress: { status, isFavorite } | null`.

### `POST /api/words` (unchanged shape)

- Adds `level` and `sortOrder` (default 0) to the insert when provided. `createWordSchema` gains optional `level` and `sortOrder`.

## 8. Web Changes

- `WordFilters` type gains `scope`; `useWords` passes `scope`, `page`, `limit`.
- `WordsPage` adds a small scope selector (All / Official / Mine) next to the chips.
- `WordCard`:
  - Badge: global words show category name (or "Catalog"); personal words show "Personal".
  - Show `level` badge when present.
  - Show progress state (mastered/learning/favorite) when `progress` is set.
  - Audio button uses `window.speechSynthesis` (free) for the term; no backend call.
  - Hide edit/delete for global words (none exist yet; keep the affordance for future).
- `WordFilter` chips already reflect server order; optionally render `icon` before name.
- Categories hook staleTime stays 5 min.

## 9. Migration / Rollout

1. Edit `apps/api/src/db/schema.ts` (additive columns + partial unique index).
2. Edit `packages/shared` schemas.
3. Create `apps/api/src/db/seeds/` JSON files.
4. Refactor `seed.ts`.
5. Edit service + routes.
6. Edit web types/hooks/components.
7. `pnpm db:generate` → review SQL → `pnpm db:migrate`.
8. `pnpm db:seed` twice (idempotent).
9. Typecheck, lint, smoke.

**Rollback**: migration is additive; revert code; columns/index remain harmless.

## 10. Verification

1. `pnpm typecheck` clean (3/3).
2. `pnpm --filter @english-learning/api build` clean.
3. `pnpm lint` no new warnings.
4. `pnpm db:generate` produces `0002_*.sql` adding columns + partial unique index.
5. `pnpm db:migrate` applies cleanly.
6. `pnpm db:seed` ×2 — second run inserts 0 new rows; counts stable.
7. `GET /api/categories` returns ordered list with `wordCount`.
8. `GET /api/words?scope=official` returns only global words; `scope=mine` only the caller's; `scope=all` both.
9. `GET /api/words?category=phrasal-verbs&q=give` narrows correctly.
10. Re-seeding does not duplicate global words (partial unique index holds).
11. Web smoke: scope selector narrows, level badge shows, audio plays, progress state displays after marking.

## 11. Constraints (must not slip)

- `db/schema.ts` remains the single schema file; migrations additive only.
- `packages/shared` is source-only; no build step.
- Zod v4; no duplicated interfaces in web.
- Error shape stays `{ error, code }`; missing secrets never crash.
- `pnpm check` green before pushing.

## 12. Open Questions

- Whether `progress` should be flattened onto `Word` (`status`, `isFavorite`) instead of nested — nested keeps `Word` readable; revisit if web ergonomics suffer.
- Whether to paginate with a `{ data, total }` envelope later — current array keeps backward compat with existing web/tests.
- Icon rendering: emoji vs lucide name — store as text and render emoji directly; lucide names require a mapping, deferred.
