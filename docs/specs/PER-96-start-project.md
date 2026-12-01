# [Design Doc] English Learning Platform — Project Bootstrap

- **Author(s)**: Agent (for PER-96)
- **Date**: 2026-11-30
- **Status**: Proposed
- **Related Issues / PRs**: Linear PER-96 (Start project)
- **Decisions**: Object storage = Neon Object Storage; Monorepo = pnpm workspaces + Turborepo.

## 1. Executive Summary & Problem Statement

Starting a new English-learning web platform from scratch. No codebase, schema, or API exists yet. This spec locks in architecture, tech choices, repo layout, and communication contracts before implementation, so the backend serves the web app today and additional clients (mobile, admin, AI integrations, bots) tomorrow without rework.

## 2. Goals & Non-Goals

### Goals

- [ ] Monorepo with `apps/web`, `apps/api`, `packages/shared` (pnpm + Turborepo).
- [ ] Shared Zod schemas consumed by web and API.
- [ ] Hono REST API on Vercel with Clerk JWT verification + Zod validation.
- [ ] API → Neon PostgreSQL via Drizzle ORM (typed queries).
- [ ] Media in Neon Object Storage; only URLs in Postgres.
- [ ] React + Vite + TS web client: Clerk auth, TanStack Query, React Hook Form + Zod.

### Non-Goals

Mobile apps, admin panel, monetization, AI features, i18n, real-time/WebSockets (v1 is REST only).

## 3. High-Level Architecture

- Single centralized REST API (Hono on Vercel) is the only data entry point.
- Clients authenticate with Clerk and call the API with a short-lived JWT.
- API verifies token, validates with Zod, reads/writes Neon via Drizzle.
- Media lives in Neon Object Storage; only URLs stored in Postgres.

## 4. Detailed Technical Design

### 4.1 Repo Layout

```
english-learning/
├── apps/
│   ├── web/          # React + Vite + TypeScript
│   └── api/          # Hono + Drizzle (Vercel serverless)
├── packages/
│   └── shared/       # Zod schemas shared by web & api
├── docs/
└── specs/
```

### 4.2 Stack

Frontend: React + Vite + TS; Tailwind + shadcn/ui; TanStack Query; React Hook Form + Zod.
Auth: Clerk (`@clerk/react`, `@hono/clerk-auth`), 60s JWTs.
Backend: Hono + TS; `@hono/zod-validator`; `@hono/clerk-auth`.
DB: Neon PostgreSQL; Drizzle ORM (`drizzle-orm`, `@neondatabase/serverless`).
Storage: Neon Object Storage for audio/images.
Hosting: Vercel (static React + Hono serverless).
Tooling: pnpm workspaces + Turborepo.

### 4.3 Shared schemas (packages/shared)

Define Zod once, infer TS types, import in both apps. Example: `lessonSchema`, `submitAnswerSchema`.

### 4.4 API contracts (base /api)

| Method | Route            | Auth | Body               | Description                |
| ------ | ---------------- | ---- | ------------------ | -------------------------- |
| GET    | /api/lessons     | JWT  | —                  | list lessons               |
| GET    | /api/lessons/:id | JWT  | —                  | lesson + audio URL         |
| POST   | /api/progress    | JWT  | submitAnswerSchema | submit answer, next lesson |
| GET    | /api/profile     | JWT  | —                  | profile/streak             |

Middleware order: clerk-auth → zod-validator → handler (Drizzle).

### 4.5 Data models (Drizzle)

Tables: `lessons` (id, title, level, audio_url, created_at), `progress` (id, clerk_user_id, lesson_id, score, completed_at), `profiles` (clerk_user_id PK, streak, updated_at). All user rows key off `clerk_user_id`.

### 4.6 Media

Upload to Neon Object Storage; store URL in Postgres; clients fetch directly from storage.

## 5. Alternatives Considered

Hono+Vercel (selected) vs Express (more ops), Next.js (couples FE/BE), Prisma (heavier), Supabase (conflicts with Clerk).

## 6. Cross-Cutting Concerns

Security: server-side JWT verify + Zod re-validation; CORS; env secrets.
Performance: client caching (TanStack), Drizzle prepared statements, Neon autoscale, media on CDN.
Observability: Vercel analytics + structured errors.
Errors: consistent `{ error, code }`, 401/400/404/500.

## 7. Migration, Rollout & Testing

Testing: unit (schemas, helpers), integration (routes), E2E (Playwright).
Rollout: scaffold → provision Neon/Clerk/Vercel/storage → API + migrations → web → deploy → smoke test.
Rollback: revert Vercel deploy; additive migrations only.

## 8. Open Questions & Risks

- Lesson seeding strategy.
- Clerk free-tier limits.
- Risk: cold starts — accept for v1.
