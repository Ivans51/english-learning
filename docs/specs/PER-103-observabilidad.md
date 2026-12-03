# [Plan] Observabilidad — Sentry + health check + Vercel Analytics (PER-103)

- **Author(s)**: Agent (for PER-103)
- **Date**: 2026-12-01
- **Status**: Implemented (2026-12-01)
- **Related Issues / PRs**: Linear PER-103 (Observabilidad); labels: English Learn
- **Depends on**: PER-96 (bootstrap), PER-99 (backend restructure), PER-102 (lint/check), PER-104 (tests, optional)
- **Stack decisions**: **Sentry** (free Developer plan) for error tracking in React + Hono; **Vercel Web Analytics** (free Hobby) for traffic; a **DB-backed `/api/health`** plus **UptimeRobot** for uptime; `ai_usage_logs` (already in schema) for Mistral cost/quota observability. No new infra, no paid tier.
- **Amendment (PER-108, 2026-12-03)**: the daily AI quota (`assertDailyQuota`, `AI_DAILY_LIMIT`) referenced below has been **removed**; `ai_usage_logs` is now written for cost observability only, not enforcement. See PER-108.

## 1. Executive Summary & Problem Statement

Vercel's Hobby plan **retains server logs for only ~1 hour**. An error a student hits at 11 PM is gone by morning, so production debugging today is blind. Worse, the current `GET /api/health` is a pure liveness stub (`{ ok: true }`) that never touches Neon, and Mistral failures are only `console.error`'d — nothing is captured, deduplicated, or emailed.

This plan adds the three free pieces the issue calls for, with zero new paid services:

1. **Sentry** wired into both apps: unhandled exceptions, React render errors, and Mistral JSON/schema failures are reported with the exact file/line, emailed to the developer, with 30 days of history.
2. **`/api/health` becomes a real readiness probe** — it runs `SELECT 1` against Neon and reports `{ status, db }`, so a free UptimeRobot monitor can alert when the API or DB goes down. `ai_usage_logs` (already recording tokens per generation) is the cost/quota observability for Mistral.
3. **Vercel Web Analytics** injected into the React app, giving page views and top pages within the 50k free monthly events.

Nothing here changes product behavior: every new dependency is optional and gated on env vars, so `pnpm dev` and `/api/health` keep working with zero config.

## 2. Goals & Non-Goals

### Goals

- [ ] Sentry initialized in `apps/api` (Hono) and `apps/web` (React), gated on `SENTRY_DSN` / `VITE_SENTRY_DSN`.
- [ ] `app.onError` and the Mistral adapter report unexpected errors to Sentry (expected `HttpError`s and 4xx are not noise).
- [ ] React errors are caught by a Sentry `ErrorBoundary` so a crashed screen reports instead of a white page.
- [ ] `GET /api/health` runs `SELECT 1` when `DATABASE_URL` is set and returns `{ status: "ok", db: "connected" }`; reports `not_configured` / `disconnected` otherwise without crashing.
- [ ] `ai_usage_logs` recording stays intact and is documented as the Mistral cost/quota observability (tokens per generation, per user, per day).
- [ ] Vercel Web Analytics `<Analytics />` mounted in the web app.
- [ ] Env vars documented in both `.env.example` files; Vercel dashboard setup documented.
- [ ] `pnpm check` stays green; Sentry SDKs do not break typecheck or Biome.

### Non-Goals

- Full APM / distributed tracing / performance monitoring beyond Sentry's default error capture (keep `tracesSampleRate` at 0 on the free tier to protect quota).
- A log aggregation platform (Datadog, Logtail, etc.) — Vercel's 1-hour log window is accepted; Sentry + UptimeRobot cover the gaps.
- An admin dashboard for `ai_usage_logs` (query Neon directly or via a future admin issue; no role system exists yet).
- Source-map upload automation in CI — documented as a manual/optional step; can be added later.
- Speed Insights, session replay, or Sentry performance (out of scope / paid-ish).
- Changing the existing error contract `{ error, code }`.

## 3. Current State (evidence)

| Area             | Today                                                                                                                                                                                                                                                       |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server errors    | `console.error("unhandled error:", err)` in `app.onError` (`apps/api/src/index.ts`); Mistral failures `console.error`'d in `lib/mistral.ts`. Nothing captured or emailed.                                                                                   |
| `/api/health`    | `routes.get("/health", (c) => c.json({ ok: true }))` in `apps/api/src/modules/health/health.routes.ts` — pure liveness, never touches DB. Exempt from auth via `requireAuth`.                                                                               |
| `ai_usage_logs`  | Table exists in `apps/api/src/db/schema.ts`; `recordUsage` in `modules/ai/ai.service.ts` inserts `userId, action, model, tokensUsed` on every successful generation (cost observability; the daily quota that once read this table was removed in PER-108). |
| Sentry           | Not installed anywhere (`node_modules/@sentry` absent).                                                                                                                                                                                                     |
| Vercel Analytics | Not installed (`@vercel/analytics` absent); `index.html` has no analytics script.                                                                                                                                                                           |
| Env              | `apps/api/src/config/env.ts` (Zod, all optional); `apps/web/.env.example` only has Clerk + API URL.                                                                                                                                                         |
| Vercel           | `apps/api/vercel.json` present (build + output). Web deployed via Vercel (Hobby) per issue.                                                                                                                                                                 |

## 4. High-Level Approach

1. **Sentry adapter (`apps/api/src/lib/sentry.ts`)**: lazy `init()` gated on `SENTRY_DSN`; `captureException(err, context?)` helper; `beforeSend` drops expected `HttpError`s with status < 500 and 4xx noise. Init early in `index.ts` (before routes) and in `dev.ts`.
2. **Hono wiring**: add `@sentry/hono`'s `sentry()` middleware (or manual request handler capture) to the `/api/*` chain; call `Sentry.captureException` inside `app.onError` for non-HttpError / 5xx cases.
3. **Mistral wiring**: in `lib/mistral.ts` catch, call `captureException` with the raw error + `{ model, stage }` tag before throwing `aiFailedError`. Schema-validation failure also captured (unexpected JSON).
4. **React wiring**: `@sentry/react` init in `main.tsx` gated on `VITE_SENTRY_DSN`; wrap `<App />` in `Sentry.ErrorBoundary` with a fallback; in `lib/api.ts` `apiFetch`, capture 5xx/network errors to Sentry with request context.
5. **Health probe**: rewrite `health.routes.ts` to run `SELECT 1` via `getDb()` when configured; return the agreed shape; keep unauthenticated.
6. **Vercel Analytics**: install `@vercel/analytics`; mount `<Analytics />` in `main.tsx`.
7. **Env + docs**: add Sentry env vars to both `.env.example` and Zod schema; document UptimeRobot + Vercel dashboard setup in README or a short ops note.

## 5. Tooling & Configuration

### 5.1 Dependencies

- `apps/api`: `@sentry/node@^8` (or `@sentry/hono` if available) — dev/prod dependency. Check `@sentry/hono` existence at install time; fall back to `@sentry/node` + manual capture (lower risk, fewer moving parts).
- `apps/web`: `@sentry/react@^8`, `@vercel/analytics@^1`.

Install:

    pnpm --filter @english-learning/api add @sentry/node
    pnpm --filter @english-learning/web add @sentry/react @vercel/analytics

### 5.2 Env (API) — add to `apps/api/src/config/env.ts`

    SENTRY_DSN: optionalString,                       // server DSN
    SENTRY_ENVIRONMENT: optionalString,                // defaults to NODE_ENV
    SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0),

And `.env.example`:

    # Sentry (optional; unset = disabled, API still boots)
    SENTRY_DSN=
    SENTRY_ENVIRONMENT=development
    SENTRY_TRACES_SAMPLE_RATE=0

### 5.3 Env (Web) — `apps/web/.env.example`

    # Sentry (optional)
    VITE_SENTRY_DSN=
    VITE_SENTRY_ENVIRONMENT=development

Read via `import.meta.env.VITE_SENTRY_DSN` (no Zod on web; guard with truthiness).

### 5.4 Sentry init (API) — `apps/api/src/lib/sentry.ts`

    import * as Sentry from "@sentry/node";
    import { env } from "../config/env";

    let initialized = false;

    export function initSentry(): void {
      if (initialized || !env.SENTRY_DSN) return;
      Sentry.init({
        dsn: env.SENTRY_DSN,
        environment: env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV ?? "development",
        tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE,
        beforeSend(event, hint) {
          const err = hint?.originalException;
          // Drop expected business errors (4xx HttpError) — they are not bugs.
          if (err && typeof err === "object" && "status" in err) {
            const status = (err as { status: number }).status;
            if (status >= 400 && status < 500) return null;
          }
          return event;
        },
      });
      initialized = true;
    }

    export function captureException(err: unknown, context?: Record<string, unknown>): void {
      if (!env.SENTRY_DSN) return;
      Sentry.captureException(err, context ? { extra: context } : undefined);
    }

    export { Sentry };

Call `initSentry()` at the top of `index.ts` (and `dev.ts` imports `app` which imports index, so once is enough; also call in smoke? no).

### 5.5 Health route — `apps/api/src/modules/health/health.routes.ts`

    import { Hono } from "hono";
    import { sql } from "drizzle-orm";
    import { env } from "../../config/env";
    import { getDb } from "../../db";

    export const routes = new Hono();

    routes.get("/health", async (c) => {
      if (!env.DATABASE_URL) {
        return c.json({ status: "ok", db: "not_configured" });
      }
      try {
        const db = getDb();
        await db.execute(sql`select 1`);
        return c.json({ status: "ok", db: "connected" });
      } catch (err) {
        return c.json({ status: "error", db: "disconnected" }, 503);
      }
    });

Keep exempt from auth (already). Note: `db.execute` exists on neon-http drizzle; verify signature. Alternative: `db.select({ v: sql<number>\`1\` }).from(...)`? Simpler: `await getDb().execute(sql\`SELECT 1\`)`. Check drizzle neon-http supports `.execute`. If not, use `const db = getDb(); await db.execute(sql\`select 1\`)`. I'll verify during implementation.

### 5.6 Mistral adapter capture

In `lib/mistral.ts`:

    import { captureException } from "./sentry";
    ...
    } catch (err) {
      if (err instanceof Error && err.name === "HttpError") throw err;
      captureException(err, { stage: "mistral.chat.complete", model: MISTRAL_MODEL });
      console.error("mistral.chat.complete failed:", err);
      throw aiFailedError("Mistral request failed");
    }
    ...
    } catch {
      captureException(new Error("Mistral returned invalid JSON"), { stage: "mistral.parse", preview: content.slice(0, 500) });
      ...
    }

And schema validation failure:

    captureException(new Error("AI response failed schema validation"), { stage: "mistral.schema", issues: parsed.error.issues });

### 5.7 Hono error handler

In `index.ts` `app.onError`:

    app.onError((err, c) => {
      if (err instanceof HttpError) {
        if (err.status >= 500) captureException(err, { path: c.req.path });
        return c.json({ error: err.message, code: err.code }, err.status as ContentfulStatusCode);
      }
      captureException(err, { path: c.req.path });
      console.error("unhandled error:", err);
      return c.json({ error: "Internal server error", code: "INTERNAL_ERROR" }, 500);
    });

### 5.8 React wiring — `apps/web/src/main.tsx`

    import * as Sentry from "@sentry/react";
    import { Analytics } from "@vercel/analytics/react";

    const sentryDsn = import.meta.env.VITE_SENTRY_DSN;
    if (sentryDsn) {
      Sentry.init({
        dsn: sentryDsn,
        environment: import.meta.env.VITE_SENTRY_ENVIRONMENT ?? (import.meta.env.PROD ? "production" : "development"),
        tracesSampleRate: 0,
      });
    }

    // wrap <App /> in <Sentry.ErrorBoundary fallback={...}>

Mount `<Analytics />` inside Providers or root (Vercel docs: place inside app, works on Vercel only).

### 5.9 `lib/api.ts` capture

In `apiFetch`, on `!res.ok` with status >= 500, or fetch throw, call `Sentry.captureException`. Guard import. Keep lightweight: dynamic import `@sentry/react` only if dsn set. Simpler: import Sentry statically (tree-shaken if unused? Sentry is large). To avoid bundle bloat when unused, conditionally init; static import still bundles. Acceptable for this app. Could use dynamic import in catch. I'll use static import but only init when dsn present; bundle includes Sentry either way. Given free tier and small app, acceptable. Document.

### 5.10 `ai_usage_logs` observability note

No code change required; ensure `recordUsage` failures are also captured to Sentry (currently `console.error`). Add `captureException` in the catch. Optionally add a SQL snippet doc for cost queries:

    SELECT date_trunc('day', created_at) AS day, action, model,
           count(*) AS generations, sum(tokens_used) AS tokens
    FROM ai_usage_logs GROUP BY 1,2,3 ORDER BY 1 DESC;

## 6. Risks & Mitigations

- **Sentry bundle size** (~200KB) on web — acceptable; init only when DSN present but module still loaded. Mitigation: dynamic import of `@sentry/react` in main.tsx behind `if (dsn)`. But ErrorBoundary needs Sentry. Could conditionally render boundary. Simpler: always import; document.
- **Health DB check latency** — `SELECT 1` over Neon serverless ~50-150ms; UptimeRobot timeout default 30s, fine. Cache not needed.
- **Sentry quota (5k errors/mo)** — `beforeSend` drops 4xx and expected HttpErrors; Mistral schema failures are real bugs worth counting. Rate-limit 429s dropped.
- **Drizzle `.execute` availability** — verify `drizzle-orm/neon-http` exposes `.execute(sql)`. If not, use `db.select({ one: sql<number>\`1\` }).from(sql\`(select 1) as t\`)` or a raw neon query. Verify in implementation.
- **Tests (PER-104)**: health response shape changes from `{ ok: true }` to `{ status, db }`. Any test asserting `{ ok: true }` would break. PER-104 spec doesn't test health, but smoke doesn't either. Check before merge. If PER-104 lands first and tests health, update them.
- **Vercel Analytics only works on Vercel domains** — in dev it's a no-op; don't expect local data.
- **Source maps** — without upload, stack traces show minified code. Document upload steps; not blocking.

## 7. Implementation Steps (checklist)

- [ ] 1. Install deps: `@sentry/node` (api), `@sentry/react` + `@vercel/analytics` (web).
- [ ] 2. Add Sentry env vars to `config/env.ts` (Zod) and both `.env.example`.
- [ ] 3. Create `apps/api/src/lib/sentry.ts` (init + captureException + beforeSend).
- [ ] 4. Call `initSentry()` in `index.ts` (top) and wire `captureException` into `app.onError`.
- [ ] 5. Wire Sentry into `lib/mistral.ts` (capture raw error + schema failures).
- [ ] 6. Add `captureException` in `recordUsage` catch (`modules/ai/ai.service.ts`).
- [ ] 7. Rewrite `modules/health/health.routes.ts` with `SELECT 1` probe.
- [ ] 8. Web: init Sentry + ErrorBoundary + mount `<Analytics />` in `main.tsx`.
- [ ] 9. Web: capture in `lib/api.ts` for 5xx/network errors.
- [ ] 10. Update README/docs with UptimeRobot setup, Vercel env var setup, source-map upload steps, and the `ai_usage_logs` cost query.
- [ ] 11. Run `pnpm check` and `pnpm smoke`; verify health endpoint manually; verify Sentry test event arrives (optional, with DSN set).
- [ ] 12. Update Linear PER-103 status → Done after verification.

## 8. Acceptance Criteria

- With `SENTRY_DSN` set, an unhandled API error appears in Sentry with file/line and is emailed.
- With `VITE_SENTRY_DSN` set, a thrown React error is captured and the ErrorBoundary fallback renders.
- `GET /api/health` returns `{ status: "ok", db: "connected" }` when DB is up; returns 503 `{ status: "error", db: "disconnected" }` when DB is down; returns 200 `{ status: "ok", db: "not_configured" }` when `DATABASE_URL` is unset.
- With no Sentry env vars, both apps boot and behave exactly as before (no crashes, no console noise beyond existing).
- Vercel Web Analytics is present in the built web bundle and records page views on the deployed Vercel URL.
- `pnpm check` green; `pnpm smoke` still passes.
- UptimeRobot monitor documented (URL, expected 200, keyword `connected`).

## 9. Open Questions

- Use `@sentry/hono` (first-party middleware) vs `@sentry/node` + manual capture? Decide at implementation based on installed version's Hono support; prefer lower surface area (`@sentry/node` manual) to avoid middleware ordering surprises.
- Should `/api/health` also report Mistral configured status? Probably not (it's a liveness/readiness probe for API+DB); keep focused. Could add `mistral: "configured"|"not_configured"` later if useful.
- Should we gate Sentry in dev to avoid noise? Yes: default `SENTRY_ENVIRONMENT` to `development` and optionally skip init when `NODE_ENV !== "production"` unless DSN explicitly set. Keep simple: init whenever DSN present.
