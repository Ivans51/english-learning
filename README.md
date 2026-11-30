# English Learning Platform

English-learning web platform built as a pnpm + Turborepo monorepo.

## Workspaces

- `apps/web` — React 19 + Vite 6 + TypeScript + Clerk + TanStack Query + React Hook Form + Zod
- `apps/api` — Hono + Clerk JWT + Zod validation + Drizzle ORM + Neon PostgreSQL + Neon Object Storage
- `packages/shared` — Shared Zod schemas consumed by both apps

## Stack

| Concern | Choice |
|---|---|
| Frontend | React 19, Vite 6, TypeScript, Tailwind, shadcn-style components, TanStack Query, React Hook Form + Zod |
| Auth | Clerk (`@clerk/react` on web, `@hono/clerk-auth` on API, JWT verification server-side) |
| Backend | Hono, `@hono/clerk-auth`, `@hono/zod-validator`, Drizzle ORM, `@neondatabase/serverless` (Neon PostgreSQL), `@neondatabase/object-storage` (Neon Object Storage) |
| DB | Neon PostgreSQL (Drizzle migrations via `drizzle-kit`) |
| Media | Neon Object Storage; only URLs stored in Postgres |
| Tooling | pnpm workspaces, Turborepo, Makefile, ESLint, Prettier, TypeScript |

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
make typecheck      # tsc for all workspaces
make lint           # eslint for web, api and shared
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

**apps/web/.env** (see `apps/web/.env.example`):

- `VITE_CLERK_PUBLISHABLE_KEY` — Clerk publishable key
- `VITE_API_URL` — Backend base URL (default `http://localhost:3000`)

## Scripts

| Command | Description |
|---|---|
| `pnpm install` | Install workspace dependencies |
| `pnpm dev` | Run web + api dev servers via Turborepo |
| `pnpm build` | Build all workspaces |
| `pnpm lint` | Lint all workspaces |
| `pnpm typecheck` | Typecheck all workspaces |
| `make db-generate` / `make db-migrate` | Drizzle migration workflow |

## API endpoints

| Method | Path | Auth | Body | Description |
|---|---|---|---|---|
| GET | `/api/health` | – | – | Health check, returns `{ ok: true }` |
| GET | `/api/lessons` | JWT | – | List lessons |
| GET | `/api/lessons/:id` | JWT | – | Lesson + audio URL |
| POST | `/api/progress` | JWT | `submitAnswerSchema` | Submit answer, return next lesson |
| GET | `/api/profile` | JWT | – | Profile / streak |
| POST | `/api/media` | JWT | multipart: `file` (+ optional `key`) | Upload audio/image to Neon Object Storage, returns `{ key, url }` |

Only media URLs are stored in Postgres (e.g. `lessons.audio_url`).

## Project layout

```
english-learning/
├── apps/
│   ├── web/           # React + Vite frontend
│   └── api/           # Hono + Drizzle backend
├── packages/
│   └── shared/        # Zod schemas + inferred types
├── docs/
├── specs/
├── Makefile
├── turbo.json
└── pnpm-workspace.yaml
```

## Deployment

- Web: Vercel static build (`pnpm --filter @english-learning/web build`), output `apps/web/dist`.
- API: Vercel serverless (Hono + `@hono/node-server`), build via `apps/api`.
