# [Plan] Tests — qué sí probar y qué NO todavía (PER-104)

- **Author(s)**: Agent (for PER-104)
- **Date**: 2026-12-01
- **Status**: Planned
- **Related Issues / PRs**: Linear PER-104
- **Depends on**: PER-96 (bootstrap), PER-99 (backend restructure), PER-102 (lint/check)
- **Decisions**: Test runner = **Vitest** (native to Vite on web, plain Node on api/shared). Scope is deliberately small: Hono route auth/validation, the Mistral cache-first path, and Zod business rules. No React component/render tests.

## 1. Executive Summary & Problem Statement

The monorepo ships **no test suite** today — `pnpm smoke` is a hand-rolled script-level check against a seeded Neon DB. PER-104 introduces the first real, repeatable tests, but keeps them **selective**:

- UI rendering (button colors, text) is explicitly out of scope: the MVP UI churns weekly and those tests become noise.
- Value concentrates in three places where a regression costs money or breaks the contract:
  1. Hono route guards (`401` without a Clerk session, `400` on invalid input).
  2. The Mistral cache-first path: a cached word must **never** call Mistral (protects the API key/quota).
  3. Zod schemas in `packages/shared`, which are the single source of truth for both API and web.

## 2. Goals & Non-Goals

### Goals

- [ ] Add Vitest to `apps/api` and `packages/shared` (and a ready-to-use config to `apps/web` for later).
- [ ] Add root + per-package `test` / `test:watch` scripts and a Turbo `test` task.
- [ ] Add Hono route tests using `app.request()` (no server, no port) for:
  - `GET /api/profile` → `401 UNAUTHORIZED` without a Clerk session.
  - `POST /api/words` → `401 UNAUTHORIZED` without a Clerk session.
  - `POST /api/words` with `term: ""` → `400 VALIDATION_ERROR` with a Clerk session.
- [ ] Add the cache test: `POST /api/words/:id/explain` on a word that already has `ai_explanation` returns the cached payload and **never calls** `generateWordExplanation` (Mistral).
- [ ] Add Zod schema tests in `packages/shared` covering accept/reject of business rules.
- [ ] Keep `pnpm check` green (Biome + `tsc`) after adding test files.

### Non-Goals

- React component/render/snapshot tests (explicitly excluded by the issue).
- End-to-end browser tests.
- Coverage thresholds or reporting (add later).
- Rewriting `pnpm smoke` — it stays as the DB integration regression net; Vitest complements it.
- Testing Mistral generation itself (requires a live key and spends quota); only the cache short-circuit is tested, with the generator mocked.

## 3. Current State (evidence)

| Area           | Today                                                                                                                                                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Test runner    | None. `apps/api` has `smoke` (`tsx src/smoke.ts`); web/shared have no test script.                                                                                                                                           |
| Vitest         | Not installed anywhere in this repo.                                                                                                                                                                                         |
| API auth       | `requireAuth` (global `/api/*`) returns `503 NO_CLERK` when `CLERK_SECRET_KEY` is unset, else `401 UNAUTHORIZED` when `getAuth(c)?.userId` is missing. Clerk middleware is registered at import time only if the key is set. |
| Validation     | `jsonValidator`/`queryValidator` run before `withUser`, so an invalid body yields `400 VALIDATION_ERROR` before any DB access.                                                                                               |
| Cache path     | `explainWord` in `words.service.ts` returns early when `found.word.aiExplanation` is set; only otherwise calls `generateWordExplanation`.                                                                                    |
| Shared schemas | `packages/shared/src/schemas/*` (Zod v4), source-only, consumed by both apps.                                                                                                                                                |
| DB             | Neon via `DATABASE_URL`; `.env` present locally with a seeded DB. `db` is `null` when unset.                                                                                                                                 |

## 4. High-Level Approach

1. Install Vitest and add minimal config per package.
2. Add a shared Clerk mock that can flip between "signed in" (fixed user id) and "signed out", plus a Mistral-generator mock, so route tests never hit Clerk network or Mistral.
3. Write Hono route tests with `app.request()`; set env vars before importing `app`.
4. Write the cache test against the seeded Neon DB (integration-style), skipping when `DATABASE_URL` is absent.
5. Write pure Zod tests in `packages/shared` (no DB, no mocks).
6. Wire `test` scripts + Turbo and update `AGENTS.md`.

## 5. Tooling & Configuration

### 5.1 Dependencies

- `apps/api`: `vitest@^4.1.0` (devDependency).
- `packages/shared`: `vitest@^4.1.0` (devDependency).
- `apps/web`: `vitest@^4.1.0` + `jsdom` (devDependency, config only — no tests in this issue).

Install with `pnpm --filter @english-learning/<pkg> add -D vitest@^4.1.0`.

### 5.2 Vitest config

`apps/api/vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    setupFiles: ["src/test/setup.ts"],
    // Keep each test file isolated; default threads are fine.
  },
});
```

`apps/api/src/test/setup.ts` sets the env before `app` is imported by tests:

```ts
process.env.CLERK_SECRET_KEY ??= "sk_test_dummy_for_vitest";
process.env.CLERK_PUBLISHABLE_KEY ??= "pk_test_dummy_for_vitest";
process.env.RATE_LIMIT_MAX = "0"; // disable limiter noise in tests
```

`packages/shared/vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
```

`apps/web/vitest.config.ts` (config only, no tests yet):

```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
```

### 5.3 Scripts

- Root `package.json`: add `"test": "turbo run test"` and `"test:watch": "pnpm -r test:watch"`.
- Per package: `"test": "vitest run"`, `"test:watch": "vitest"`.
- `turbo.json`: add `"test": { "dependsOn": ["^build"] }` (shared has no build, fine).
- Update `AGENTS.md` commands section.

## 6. Test Layout

```
apps/api/src/
  test/
    setup.ts
    mocks/
      clerk.ts        // mutable signed-in/signed-out state
      mistral.ts      // spy on generateWordExplanation
    routes/
      auth.test.ts         // 401 cases
      validation.test.ts   // 400 case
    cache/
      explain-cached.test.ts
packages/shared/src/
  schemas/
    *.test.ts            // one per schema group (or one schemas.test.ts)
```

## 7. Mocking Strategy

### 7.1 Clerk (`apps/api/src/test/mocks/clerk.ts`)

```ts
import { vi } from "vitest";

export const clerkState = vi.hoisted(() => ({ userId: null as string | null }));

vi.mock("@clerk/backend", () => ({
  createClerkClient: () => ({
    authenticateRequest: async () => ({
      status: clerkState.userId ? "active" : "signed-out",
      headers: null,
      toAuth: () => ({ userId: clerkState.userId }),
    }),
  }),
}));
```

Tests import `clerkState` and set `clerkState.userId = "..."` / `null`. Because `vi.mock` is hoisted, the mock is in place before `app` is imported. Tests import `app` via dynamic import after setting env:

```ts
process.env.CLERK_SECRET_KEY = "sk_test_dummy_for_vitest";
process.env.CLERK_PUBLISHABLE_KEY = "pk_test_dummy_for_vitest";
const { default: app } = await import("../../index");
```

### 7.2 Mistral generator

```ts
import { vi } from "vitest";

export const generateSpy = vi.hoisted(() => vi.fn());

vi.mock("../../modules/ai/ai.service", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../modules/ai/ai.service")>();
  return { ...actual, generateWordExplanation: generateSpy };
});
```

`generateSpy` throws if invoked; the cache test asserts `expect(generateSpy).not.toHaveBeenCalled()`.

### 7.3 Database

Integration tests use the real Neon DB from `DATABASE_URL` and skip when it is unset:

```ts
const describeDb = process.env.DATABASE_URL ? describe : describe.skip;
```

They create a test user via `getOrCreateByClerkId(TEST_CLERK_ID)` and clean up rows in `afterAll`/`afterEach`, mirroring `smoke.ts`.

## 8. Hono Route Tests

### 8.1 Auth (`routes/auth.test.ts`)

```ts
import { describe, it, expect, beforeEach } from "vitest";

process.env.CLERK_SECRET_KEY = "sk_test_dummy_for_vitest";
process.env.CLERK_PUBLISHABLE_KEY = "pk_test_dummy_for_vitest";
process.env.RATE_LIMIT_MAX = "0";

import { clerkState } from "../mocks/clerk";
// side-effect: registers the mock
import "../mocks/clerk";

let app: Awaited<ReturnType<typeof import("../../index").default>>;
beforeAll(async () => {
  ({ default: app } = await import("../../index"));
});

beforeEach(() => {
  clerkState.userId = null;
});

describe("auth guards", () => {
  it("GET /api/profile → 401 without a session", async () => {
    const res = await app.request("/api/profile");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: "Unauthorized",
      code: "UNAUTHORIZED",
    });
  });

  it("POST /api/words → 401 without a session", async () => {
    const res = await app.request("/api/words", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ term: "hello" }),
    });
    expect(res.status).toBe(401);
  });
});
```

### 8.2 Validation (`routes/validation.test.ts`)

```ts
beforeEach(() => {
  clerkState.userId = "vitest_user"; // authenticated, so request reaches the validator
});

it("POST /api/words with empty term → 400", async () => {
  const res = await app.request("/api/words", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ term: "" }),
  });
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({
    error: "Invalid request",
    code: "VALIDATION_ERROR",
  });
});
```

The validator runs before `withUser`, so no DB row is created for the invalid request.

## 9. Cache Test (`cache/explain-cached.test.ts`)

```ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, isNotNull } from "drizzle-orm";
import { getDb } from "../../db";
import { words } from "../../db/schema";
import { getOrCreateByClerkId } from "../../modules/users/users.service";
import { clerkState } from "../mocks/clerk";
import "../mocks/clerk";
import "../mocks/mistral";
import { generateSpy } from "../mocks/mistral";

const TEST_CLERK_ID = "vitest_cache_user";
const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

describeDb("explain cached path", () => {
  let app: any;
  let cachedWordId: string;

  beforeAll(async () => {
    process.env.CLERK_SECRET_KEY = "sk_test_dummy_for_vitest";
    process.env.CLERK_PUBLISHABLE_KEY = "pk_test_dummy_for_vitest";
    process.env.RATE_LIMIT_MAX = "0";
    ({ default: app } = await import("../../index"));

    const db = getDb();
    const [row] = await db
      .select({ id: words.id })
      .from(words)
      .where(isNotNull(words.aiExplanation))
      .limit(1);
    if (!row) throw new Error("seed must contain a word with ai_explanation");
    cachedWordId = row.id;

    await getOrCreateByClerkId(TEST_CLERK_ID);
    clerkState.userId = TEST_CLERK_ID;
  });

  afterAll(async () => {
    const db = getDb();
    const { users } = await import("../../db/schema");
    await db.delete(users).where(eq(users.clerkId, TEST_CLERK_ID));
  });

  it("returns the cached explanation and never calls Mistral", async () => {
    generateSpy.mockImplementation(() => {
      throw new Error("Mistral must not be called on a cache hit");
    });

    const res = await app.request(`/api/words/${cachedWordId}/explain`, {
      method: "POST",
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.aiExplanation?.definition).toBeTruthy();
    expect(generateSpy).not.toHaveBeenCalled();
  });
});
```

Notes:

- The route is `POST /api/words/:id/explain`, so `app.request` uses `POST`.
- `generateSpy` is mocked at module level; the implementation throw is a belt-and-braces guard in case the mock is wired incorrectly.
- A global seeded word is visible to any user (`canSee` allows `userId === null`), so the test user can explain it.

## 10. Shared Zod Schema Tests (`packages/shared`)

One file `packages/shared/src/schemas/schemas.test.ts` (or split by domain). Cover business rules:

| Schema                  | Accept                                                                    | Reject                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `levelSchema`           | `"A1"`, `"C2"`                                                            | `"a1"`, `""`, `null`                                                                                                              |
| `createWordSchema`      | `{ term: "give up" }`, with optional translation/phonetic/categoryId uuid | `{}` (missing term), `{ term: "" }`, `{ term: "x".repeat(81) }`, `{ categoryId: "not-uuid" }`, `{ translation: "x".repeat(201) }` |
| `wordsQuerySchema`      | `{}`, `{ category: "business", q: "give" }`                               | `{ category: "" }`, `{ q: "" }`                                                                                                   |
| `updateProfileSchema`   | `{ englishLevel: "B2" }`, `{ dailyGoalWords: 25 }`, multiple fields       | `{}` (refine requires ≥1), `{ dailyGoalWords: 0 }`, `{ dailyGoalWords: 201 }`, `{ displayName: "" }`                              |
| `submitAnswerSchema`    | valid uuid + answer 1..5000 chars                                         | missing lessonId, bad uuid, empty answer, >5000 chars                                                                             |
| `userSchema`            | full valid object                                                         | missing fields, negative streak, dailyGoalWords 0                                                                                 |
| `wordExplanationSchema` | valid nested object with examples array                                   | missing definition, examples not array                                                                                            |
| `topicContentSchema`    | valid                                                                     | rules not array                                                                                                                   |
| `categorySchema`        | valid                                                                     | empty slug/name                                                                                                                   |
| `topicSchema`           | `contentAi: null` allowed                                                 | bad level, bad createdByUserId                                                                                                    |
| `aiExampleSchema`       | valid triple                                                              | missing note                                                                                                                      |

Use `safeParse` and assert `success` plus, on failure, that issues exist (no exact message coupling).

## 11. Risks & Mitigations

- **Clerk middleware network**: mitigated by mocking `@clerk/backend` entirely; no real secret needed in CI, though local `.env` has one.
- **DB availability in CI**: integration tests skip when `DATABASE_URL` is unset; auth/validation/shared tests still run. Document required secret for full coverage.
- **Module import ordering**: env + `vi.mock` must precede `import app`. Use dynamic `await import("../../index")` inside `beforeAll` after setting env and side-effect mock imports.
- **Rate limiter cross-test state**: set `RATE_LIMIT_MAX=0` in setup to disable.
- **Biome on test files**: avoid `any` where possible; `app: any` is acceptable but prefer `Hono` type. Biome may flag unused vars; keep tests tight.
- **Flaky cleanup**: delete test users in `afterAll`; use unique clerk ids (`vitest_cache_user`) to avoid collisions with `smoke.ts`.
- **Shared has no build**: Vitest resolves `@english-learning/shared` via package `main` → `src/index.ts`, works under Vite transform.

## 12. Implementation Steps (checklist)

- [ ] Install Vitest (+ jsdom for web) in api/shared/web.
- [ ] Add vitest configs and setup file.
- [ ] Add test scripts and Turbo `test` task; update AGENTS.md.
- [ ] Implement Clerk + Mistral mocks.
- [ ] Write `routes/auth.test.ts` and `routes/validation.test.ts`.
- [ ] Write `cache/explain-cached.test.ts`.
- [ ] Write shared schema tests.
- [ ] Run `pnpm test` and `pnpm check`; fix findings.
- [ ] (Optional) Add a GitHub Actions job running `pnpm test` after `pnpm check`.

## 13. Acceptance Criteria

- `pnpm --filter @english-learning/api test` runs the 3 route tests + cache test (cache/integration skip gracefully without DB).
- `pnpm --filter @english-learning/shared test` runs schema tests, all green.
- `pnpm test` passes in an environment with `DATABASE_URL` set.
- No React component tests added.
- `pnpm check` remains green.
