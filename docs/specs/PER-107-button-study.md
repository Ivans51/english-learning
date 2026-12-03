# [Plan] "Validar conocimiento" button — study flow + guarded AI chat (PER-107)

- **Author(s)**: Agent (for PER-107)
- **Date**: 2026-12-02
- **Status**: Implemented (2026-12-02)
- **Related Issues / PRs**: Linear PER-107 (Button study)
- **Depends on**: PER-99 (backend project), PER-98 (web structure), PER-104 (tests), PER-106 (word order/catalog)
- **Stack decisions**: additive migration only; `db/schema.ts` stays the single schema file; shared Zod v4 contracts; Phase A challenges are 100% local (no Mistral); a single Mistral endpoint for Phase B with a per-action daily cap, 6-message history window and `maxTokens: 250`; no chat-history table (React state only, persist result only).
- **Amendment (PER-108, 2026-12-03)**: the per-action chat quota (`AI_CHAT_DAILY_LIMIT`, `assertChatQuota`, `429 AI_QUOTA_EXCEEDED`) described below has been **removed**. The 6-message history window and `maxTokens: 250` cap remain; the daily cap does not. See PER-108.

## Steps

- [ ] 1. Schema: add `mastery_score` (int, default 0) and `checks_passed` (jsonb string[]) to `user_word_progress`.
- [ ] 2. Shared contracts: extend `Word.progress` with `masteryScore`/`checksPassed`; add `progressCheckSchema`, `practiceChatRequestSchema`, `practiceChatResponseSchema`.
- [ ] 3. Mistral adapter: add `completeChatJson({ system, messages, schema, maxTokens })` (multi-turn, token-capped) alongside `completeJson`.
- [ ] 4. AI service: add `practiceChat()` (quota + history cap + usage log) and `recordCheck()` (mastery math, status transitions); add `assertChatQuota`.
- [ ] 5. Words routes: `POST /api/words/:id/check` (local, free) and `POST /api/words/:id/practice-chat` (Mistral, rate-limited).
- [ ] 6. Web: `StudySheet` (Sheet) with Phase A local challenges + Phase B mini-chat; "🎯 Validar conocimiento" button on `WordCard`; hooks + api client; progress badge.
- [ ] 7. Env: `AI_CHAT_DAILY_LIMIT` (20), `AI_CHAT_MAX_TOKENS` (250), `AI_CHAT_HISTORY` (6).
- [ ] 8. Migration + seed (none) + verification matrix.

---

## 1. Executive Summary & Problem Statement

Learners can already browse catalog/personal words, hear a term via the browser's `speechSynthesis`, and generate a one-shot AI explanation (cached in Neon). But nothing verifies that a student _actually knows_ a word — `user_word_progress.status` is never written anywhere in the codebase (grep: only reads). There is no "study" affordance and no way to move a word to `mastered`.

PER-107 asks for a **"🎯 Validar conocimiento"** button that opens a guided panel (Sheet) per word:

- **Phase A — local, $0**: 2–3 instant challenges the browser can grade with data we already have (listening via `speechSynthesis`, meaning multiple-choice, active-recall typing). No Mistral call.
- **Phase B — Mistral chat**: a focused mini-chat that (a) takes the initiative with a level-adapted prompt, (b) grades a student sentence _or_ answers a doubt, and (c) returns `{ reply, passedValidation }` so the backend can mark the word mastered the instant the student uses it correctly.

The design must protect the free Mistral tier: per-user/per-day chat cap, a 6-message history window, `maxTokens: 250`, and `responseFormat: json_object`.

## 2. Goals & Non-Goals

### Goals

- [ ] A per-word **"Validar conocimiento"** button opens a `Sheet` (right side) with the study flow.
- [ ] **Phase A (free/local)**: listening (audio → choose/type), meaning (term↔translation, 4 options), writing (translation/cloze → type the term). Each graded client-side; a small **"No puedo hablar ahora / Saltar"** escape on the optional speaking step.
- [ ] **Phase B (Mistral)**: focused chat seeded with an AI opener adapted to `englishLevel`; grades a sentence or answers a question; returns `{ reply, passedValidation }`.
- [ ] **Mastery rule**: `mastery_score` 0–100, **+25 per distinct check type passed** (meaning, listening, writing, context, speaking), capped at 100; `status` becomes `mastered` at 100 (or per spec), `learning` once any check passes, `new` otherwise. `timesReviewed` and `lastReviewedAt` maintained. No single lucky hit masters a word.
- [ ] **Quota guard**: chat messages capped per user/day (`AI_CHAT_DAILY_LIMIT`, default 20), separate from generation quota; only successful turns logged to `ai_usage_logs` (`action = 'chat'`).
- [ ] **Token guard**: system prompt + **last 6 messages only**, `mistral-small-latest`, `maxTokens: 250`.
- [ ] `pnpm check` green; `pnpm db:generate` produces one additive migration; `pnpm smoke` still passes.

### Non-Goals

- No `chat_history` table — history lives in React state while the panel is open; only the result (`mastery_score`/`status`/`checks_passed`) persists.
- No server-side pronunciation grading — speaking uses the browser `SpeechRecognition` when available and is always skippable; it never blocks mastery.
- No spaced-repetition scheduler / due-date engine in this PR (we keep `timesReviewed` + `lastReviewedAt` so a later PR can add it).
- No new AI provider, no streaming, no tool/function calling.
- No change to the existing `explain` flow, topics, or media.

## 3. Current State (evidence)

| Area            | Today                                                                                                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Schema          | `user_word_progress`: id, userId, wordId, `status` (new\|learning\|mastered, default new), `timesReviewed`, `isFavorite`, `lastReviewedAt`. **No mastery score, no per-check tracking.**               |
| Progress writes | **None.** `words.service.ts` only _reads_ progress (LEFT JOIN + one select in `explainWord`). Nothing ever sets `mastered`.                                                                            |
| AI adapter      | `lib/mistral.ts` `completeJson({ system, user, schema })` — single user turn, no `maxTokens`, no history. `MISTRAL_MODEL = "mistral-small-latest"`.                                                    |
| AI service      | `ai.service.ts`: `assertDailyQuota` (counts **all** `ai_usage_logs` today vs `AI_DAILY_LIMIT`=10), `recordUsage`, `generateWordExplanation`, `generateTopicExplanation`. No chat, no per-action quota. |
| AI routes       | No `ai.routes.ts`; AI is called from `words`/`topics` services.                                                                                                                                        |
| Web words       | `WordCard` has 🔊 Listen (`speechSynthesis`) + Explain/Details. `WordsPage` renders cards. `sheet.tsx` (Radix) available but unused. Hooks: `useWords`, `useExplainWord`, `useRegisterWord`.           |
| Shared          | `wordSchema.progress = { status, isFavorite } \| null`. No mastery, no chat/check schemas.                                                                                                             |
| Errors          | `HttpError` → `{ error, code }`; `quotaExceededError` (429 AI_QUOTA_EXCEEDED), `aiFailedError` (502), `aiNotConfiguredError` (503).                                                                    |

## 4. Target Schema (additive)

```ts
// user_word_progress — additive columns only
export const userWordProgress = pgTable(
  "user_word_progress",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    wordId: uuid("word_id")
      .notNull()
      .references(() => words.id),
    status: text("status").notNull().default("new"), // new | learning | mastered
    timesReviewed: integer("times_reviewed").notNull().default(0),
    isFavorite: boolean("is_favorite").notNull().default(false),
    lastReviewedAt: timestamp("last_reviewed_at"),
    // NEW:
    masteryScore: integer("mastery_score").notNull().default(0), // 0..100
    checksPassed: jsonb("checks_passed")
      .$type<CheckType[]>()
      .notNull()
      .default([]), // distinct check types already credited
  },
  (table) => [
    uniqueIndex("user_word_progress_user_word_unique").on(
      table.userId,
      table.wordId,
    ),
  ],
);
```

`CheckType = "meaning" | "listening" | "writing" | "context" | "speaking"` (defined in `shared`, imported by schema for the `$type`). Migration is additive (`0003_*.sql`); existing rows default to `mastery_score = 0`, `checks_passed = '[]'`.

## 5. Shared Contracts (`packages/shared`)

```ts
// word.ts — extend progress
progress: z
  .object({
    status: z.enum(["new", "learning", "mastered"]),
    isFavorite: z.boolean(),
    masteryScore: z.number().int().min(0).max(100),
    checksPassed: z.array(checkTypeSchema),
  })
  .nullable(),

// NEW file: study.ts (exported from index.ts)
export const checkTypeSchema = z.enum([
  "meaning",
  "listening",
  "writing",
  "context",
  "speaking",
]);
export type CheckType = z.infer<typeof checkTypeSchema>;

/** POST /api/words/:id/check — a locally-graded challenge result. */
export const progressCheckSchema = z.object({
  check: checkTypeSchema,
  passed: z.boolean(),
});
export type ProgressCheckInput = z.infer<typeof progressCheckSchema>;

/** POST /api/words/:id/practice-chat */
export const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(2000),
});
export const practiceChatRequestSchema = z.object({
  messages: z.array(chatMessageSchema).min(1).max(50), // server trims to last N
});
export const practiceChatResponseSchema = z.object({
  reply: z.string(),
  passedValidation: z.boolean(),
});
export type PracticeChatRequest = z.infer<typeof practiceChatRequestSchema>;
export type PracticeChatResponse = z.infer<typeof practiceChatResponseSchema>;
```

## 6. Mistral adapter (`lib/mistral.ts`)

Add a multi-turn sibling; keep `completeJson` untouched for the existing explain/topic flows.

```ts
export async function completeChatJson<T>(input: {
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  schema: z.ZodType<T>;
  maxTokens?: number; // default 250
}): Promise<JsonCompletion<T>> {
  // same try/catch + JSON.parse + schema.safeParse as completeJson,
  // but messages: [{role:"system",...}, ...input.messages]
  // and chat.complete({ ..., maxTokens: input.maxTokens ?? 250 })
}
```

No `temperature` change; JSON mode guarantees shape, Zod guarantees keys.

## 7. AI service (`modules/ai/ai.service.ts`)

```ts
export type AiAction = "word" | "topic" | "chat";

/** Chat-specific daily cap, counted from ai_usage_logs where action='chat'. */
export async function assertChatQuota(userId: string): Promise<void> {
  // count() where userId AND action='chat' AND createdAt >= startOfLocalDay()
  // if count >= env.AI_CHAT_DAILY_LIMIT -> throw quotaExceededError()
}

export async function practiceChat(input: {
  userId: string;
  level: Level;
  term: string;
  translation?: string | null;
  history: { role: "user" | "assistant"; content: string }[];
}): Promise<PracticeChatResponse> {
  await assertChatQuota(input.userId);
  const windowed = input.history.slice(-env.AI_CHAT_HISTORY); // last 6
  const { data, tokens } = await completeChatJson({
    system: practiceChatSystemPrompt(
      input.level,
      input.term,
      input.translation,
    ),
    messages: windowed,
    schema: practiceChatResponseSchema,
    maxTokens: env.AI_CHAT_MAX_TOKENS,
  });
  await recordUsage(input.userId, "chat", tokens);
  return data;
}
```

`recordUsage` already accepts an `action` string — widen `AiAction` to include `"chat"`. `assertDailyQuota` (generation) stays as-is and does **not** apply to chat; chat uses `assertChatQuota`.

### Mastery recording (in `words.service.ts`, reused by both routes)

```ts
async function applyCheck(user, wordId, check: CheckType, passed: boolean) {
  // load or create progress row (upsert on user+word)
  // if passed && !checksPassed.includes(check):
  //   checksPassed = [...checksPassed, check]
  //   masteryScore = min(100, checksPassed.length * 25)
  // status = masteryScore >= 100 ? "mastered"
  //        : checksPassed.length > 0 ? "learning" : "new"
  // timesReviewed += 1; lastReviewedAt = now
  // return updated public progress
}
```

The practice-chat route calls `applyCheck(..., "context", passedValidation)` only when `passedValidation === true`.

## 8. Endpoints (`modules/words/words.routes.ts`)

### `POST /api/words/:id/check` — free, local grade

- Body: `progressCheckSchema` (`{ check, passed }`), validated with `jsonValidator`.
- Auth + DB required; 404 if word missing/not visible (reuse `canSee`).
- No Mistral, no AI rate limit. Returns the updated `Word` (with new `progress`).
- Purpose: lets Phase A persist meaning/listening/writing/speaking passes.

### `POST /api/words/:id/practice-chat` — Mistral, guarded

- Body: `practiceChatRequestSchema` (`{ messages }`), validated with `jsonValidator`.
- Middleware: `rateLimit({ windowMs: env.AI_RATE_LIMIT_WINDOW_MS, max: env.AI_RATE_LIMIT_MAX })` (same as explain).
- Auth + DB required; 404 if word missing/not visible.
- Calls `practiceChat(...)`; on `passedValidation === true` also `applyCheck(..., "context", true)`.
- Returns `PracticeChatResponse` (`{ reply, passedValidation }`). Errors bubble as `{ error, code }` (`AI_QUOTA_EXCEEDED`, `AI_FAILED`, `AI_NOT_CONFIGURED`).

Both routes validate `id` with the existing `wordIdSchema` (uuid) → 404 on miss.

## 9. Web changes

### API client (`features/words/words.api.ts`)

```ts
export async function checkWord(
  wordId,
  input: ProgressCheckInput,
  token,
): Promise<Word>;
export async function practiceChat(
  wordId,
  input: PracticeChatRequest,
  token,
): Promise<PracticeChatResponse>;
```

### Hooks (`features/words/hooks/`)

- `useCheckWord()` — mutation → `POST /words/:id/check`; on success `setQueryData(["word", id])` + invalidate `["words", userId]`.
- `usePracticeChat()` — mutation → `POST /words/:id/practice-chat`; on `passedValidation` invalidate words query so the badge flips to mastered. Surfaces `ApiError` for `AiErrorNotice`.

### `StudySheet` (`features/words/components/StudySheet.tsx`)

Right-side `Sheet` (reuse `components/ui/sheet.tsx`), keyed by the selected word. Internal step state: `intro → phaseA → phaseB`.

- **Header**: word term + translation + current `masteryScore` (e.g. a small `0/100` or 4-segment bar) + close.
- **Phase A (local, instant)** — run against the already-loaded word + category peers:
  1. **Listening**: `speechSynthesis` speaks `term` (no text shown); 4 text options (correct term + 3 distractors from same category) **or** a short dictation input. Grade locally → `useCheckWord({ check: "listening", passed })`.
  2. **Meaning**: show `term`, pick the Spanish translation from 4 (or reverse). → `check: "meaning"`.
  3. **Writing**: show translation/cloze (`Never ___ ___!`), type the term. → `check: "writing"`.
  - Each step: immediate ✓/✗, "Try again" or "Next". A **"Saltar"** link throughout.
  - **Speaking (optional)**: if `"SpeechRecognition" in window` show a mic button; else hide. Always a **"No puedo hablar ahora / Saltar"** button. → `check: "speaking"` on success only.
- **Phase B (Mistral)** — a "Continue to AI practice" button (or auto after Phase A):
  - On open, **auto-send** the AI opener (backend seeds the first assistant message; frontend shows it immediately without a round-trip — the opener is generated from level/term locally or returned by a tiny bootstrap; simplest: render a static level-aware opener and send the user's first message to the endpoint).
  - Message list (assistant/user bubbles) + input + send. Each send calls `usePracticeChat` with the in-state history.
  - Render `reply` as a normal chat message. When `passedValidation` flips true → show a **"✅ ¡Dominada en contexto!"** badge, disable further sends, invalidate the words query.
  - Errors → `AiErrorNotice` (quota / not configured / failed) with retry.
- **Close**: history discarded; only `mastery_score`/`status`/`checks_passed` persisted server-side.

### `WordCard`

- Add **"🎯 Validar conocimiento"** button → opens `StudySheet` for that word (lift `onStudy(word)` callback to `WordsPage`, matching the existing `onExplain` pattern — keep the card "dumb").
- Show a compact mastery indicator when `progress` exists (e.g. `mastered` badge already present; add `masteryScore` as `n%`).

### `WordsPage`

- Hold `studyWordId` state; render `<StudySheet word={...} onOpenChange>`; pass `onStudy` to each `WordCard`.

## 10. Prompt (`modules/ai/ai.prompts.ts`)

```ts
export function practiceChatSystemPrompt(
  level: Level,
  term: string,
  translation?: string | null,
): string {
  // Spanish teacher, level-adapted (reuse LEVEL_GUIDANCE).
  // Goal: get the student to USE the word in a self-written sentence, or answer a doubt.
  // JSON only, exact keys: "reply" (string, Spanish, short, encouraging, with a concrete correction/next step),
  //                        "passedValidation" (boolean — true ONLY if the student used `term` correctly in context).
  // If the user asks a question, answer briefly in Spanish with a short example, then invite them to try a sentence.
  // Never mark passedValidation true for a question or a wrong/incomplete sentence.
}
```

## 11. Env (`config/env.ts`)

```ts
AI_CHAT_DAILY_LIMIT: z.coerce.number().int().positive().default(20),
AI_CHAT_MAX_TOKENS: z.coerce.number().int().positive().default(250),
AI_CHAT_HISTORY: z.coerce.number().int().positive().default(6),
```

Add to `.env.example` (both apps where relevant) with comments. Missing `MISTRAL_API_KEY` still boots; chat route returns `AI_NOT_CONFIGURED`.

## 12. Migration / Rollout

1. Edit `db/schema.ts` (2 additive columns) + import `CheckType`.
2. Edit `packages/shared` (`word.ts` progress, new `study.ts`, export from `index.ts`).
3. Add `completeChatJson` to `lib/mistral.ts`.
4. Add `assertChatQuota` + `practiceChat` to `ai.service.ts`; widen `AiAction`.
5. Add `applyCheck` + wire routes in `words.service.ts` / `words.routes.ts`.
6. Add env vars + `.env.example`.
7. Web: api client, hooks, `StudySheet`, `WordCard` button, `WordsPage` wiring.
8. `pnpm db:generate` → review SQL → `pnpm db:migrate`.
9. `pnpm check` (Biome + tsc) + `pnpm smoke`.

**Rollback**: additive columns are harmless if reverted; drop the new routes/UI to disable.

## 13. Verification

1. `pnpm typecheck` clean (web/api/shared).
2. `pnpm lint` no new warnings.
3. `pnpm db:generate` → one `0003_*.sql` adding `mastery_score` + `checks_passed` with safe defaults.
4. `pnpm db:migrate` applies cleanly; existing rows read `mastery_score = 0`, `checks_passed = []`.
5. `POST /words/:id/check` with `{check:"meaning",passed:true}` → `masteryScore` 25, `status` learning, `checksPassed:["meaning"]`; repeating the same check does **not** double-count.
6. Four distinct checks pass → `masteryScore` 100, `status` mastered; `timesReviewed` increments; `lastReviewedAt` set.
7. `POST /words/:id/practice-chat` returns `{ reply, passedValidation }`; a correct sentence → `passedValidation:true` and `checksPassed` gains `"context"`.
8. Chat quota: after `AI_CHAT_DAILY_LIMIT` successful turns, next call → 429 `AI_QUOTA_EXCEEDED`; generation quota unaffected.
9. History cap: sending 50 messages only forwards the last 6 to Mistral (assert via log/usage token sanity).
10. `MISTRAL_API_KEY` unset → chat returns 503 `AI_NOT_CONFIGURED`; Phase A still works fully offline.
11. Web: Sheet opens from the button; Phase A grades instantly; speaking step shows **Saltar** and never blocks; Phase B opener appears, chat renders, success badge shows and card flips to mastered.

## 14. Constraints (must not slip)

- `db/schema.ts` single schema file; migrations additive only.
- `packages/shared` source-only, Zod v4, no duplicated interfaces in web.
- Error shape stays `{ error, code }`; missing secrets never crash boot.
- Chat isolation: chat quota (`action='chat'`) is separate from generation quota; only successful turns logged.
- History window + `maxTokens` are enforced server-side, not trusted from the client.
- `pnpm check` green before pushing.

## 15. Open Questions

- **Mastery threshold**: `mastered` at 100 (all 5) may be strict; alternative is `mastered` at ≥75 (4/5) with speaking optional. Decide default (leaning: speaking optional, so 4 non-speaking checks = 100).
- **Opener bootstrap**: render a static level-aware opener client-side, or add a tiny `GET` bootstrap? Leaning static to avoid an extra Mistral hit.
- **`checks_passed` type**: jsonb string[] (chosen, consistent with existing jsonb) vs native `text[]`. Revisit if we add a scheduler.
- **Speaking**: keep `SpeechRecognition` (Chrome/Edge only) behind a feature check, or defer speaking entirely to a later PR? Leaning: ship the skippable version now.
