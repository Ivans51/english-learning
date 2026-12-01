# [Design Doc] English Learning Platform — shadcn/ui + Project Restructure

- **Author(s)**: Agent (for PER-98)
- **Date**: 2026-11-30
- **Status**: Implemented (2026-12-01)
- **Related Issues / PRs**: Linear PER-98 (Add shadcn and update structure project)
- **Depends on**: PER-96 (project bootstrap)
- **Decisions**: Tailwind CSS v4 via `@tailwindcss/vite`; shadcn/ui installed on demand (button, input, textarea, card, badge, dialog first); feature-folder structure under `src/features/`.

## 1. Executive Summary & Problem Statement

The web app (`apps/web`) currently has no styling system and a flat, growing-chaos structure: `App.tsx` mixes routing, data fetching, and presentational UI; auth views live in `views/`; a single component sits in `components/`; there is no CSS file at all (the README's Tailwind claim is false). This spec adds Tailwind CSS + shadcn/ui as the styling foundation and reorganizes `src/` by layers and features so the app can grow past the current lessons screen without the common "40 loose files in `src/components/`" mess.

## 2. Goals & Non-Goals

### Goals

- [x] Tailwind CSS v4 wired into Vite (`@tailwindcss/vite`) with `src/index.css` theme variables.
- [x] shadcn/ui initialized (`components.json`, `cn()` util, path alias `@/*`).
- [x] First shadcn components installed on demand: `button`, `input`, `textarea`, `card`, `badge`, `dialog`.
- [x] Target folder layout: `components/{ui,layout,shared}`, `features/*`, `pages/`.
- [x] `App.tsx` reduced to routes only; data fetching moved into feature hooks (TanStack Query).
- [x] Presentational components take plain props — no Clerk/Hono/TanStack knowledge inside (rule of the "dumb screen").
- [x] Existing UI migrated to the new structure without behavior changes.

### Non-Goals

- Building features that don't exist yet (`words`, `topics`, `profile`) — the structure is set up with the existing lessons feature as the pattern; empty feature folders are not created.
- Installing all ~40 shadcn components (install only when a component is actually needed).
- Visual redesign / new screens, backend or API changes, mobile layout (Sidebar/MobileBottomNav are future `components/layout/` additions, not in this issue).
- i18n, dark-mode toggle (CSS variables support it later via shadcn themes).

## 3. High-Level Architecture

Two layers of organization inside `apps/web/src/`:

1. **By layer** — `components/ui` (generic shadcn primitives), `components/layout` (app shell), `components/shared` (own reusable pieces), `pages/` (routable screens).
2. **By feature** — `features/<name>/{components,hooks,<name>.api.ts}` groups everything belonging to one platform section. New platform sections (words, topics, profile) copy the lessons pattern.

Data flows one way: `page → feature hook (TanStack Query) → feature .api.ts → Hono API`. Components below the page receive only plain props.

## 4. Detailed Technical Design

### 4.1 Tooling setup

- Deps: `tailwindcss@^4`, `@tailwindcss/vite`; plugin added to `apps/web/vite.config.ts`.
- `src/index.css`: `@import "tailwindcss";` + shadcn theme CSS variables (`--background`, `--foreground`, `--primary`, …); imported in `main.tsx`.
- Path alias `@/*` → `src/*` configured in **both** `vite.config.ts` and `tsconfig.json` (shadcn requirement).
- `shadcn@latest init` adds: `components.json`, `src/lib/utils.ts` (`cn()`), deps `clsx`, `tailwind-merge`, `class-variance-authority`, `lucide-react`.

### 4.2 Target structure

```
apps/web/src/
├── components/
│   ├── ui/                 <-- shadcn output: button, input, textarea, card, badge, dialog
│   ├── layout/             <-- AppLayout.tsx (logo/header shell around routes)
│   └── shared/             <-- AudioButton.tsx, EmptyState.tsx (own reusable pieces)
│
├── features/
│   └── lessons/            <-- existing "learn a lesson" functionality
│       ├── components/     <-- LessonCard.tsx, AnswerForm.tsx
│       ├── hooks/          <-- useLessons.ts, useSubmitAnswer.ts (TanStack Query)
│       └── lessons.api.ts  <-- getLessons/submitAnswer (moved from lib/api.ts)
│
├── pages/                  <-- LessonsPage.tsx, LessonDetailPage.tsx,
│                               SignInPage.tsx, SignUpPage.tsx
├── lib/                    <-- utils.ts (shadcn cn())
└── main.tsx, App.tsx       <-- App.tsx = routes only
```

### 4.3 Migration mapping (existing → target)

| Current                                                                | Target                                                                                                  |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `App.tsx` (routing + queries + inline JSX)                             | `App.tsx` (routes only) + `pages/LessonsPage.tsx`, `pages/LessonDetailPage.tsx`                         |
| `App.tsx` `useQuery(["lessons"])` / `useMutation(submit)`              | `features/lessons/hooks/useLessons.ts`, `useSubmitAnswer.ts`                                            |
| `lib/api.ts` (`getLessons`, `submitAnswer`)                            | `features/lessons/lessons.api.ts`                                                                       |
| `components/AnswerForm.tsx`                                            | `features/lessons/components/AnswerForm.tsx` (shadcn `Textarea` + `Button`)                             |
| Duplicated `<audio controls>` (2 places)                               | `components/shared/AudioButton.tsx`                                                                     |
| Inline `<button>`/`<h1>`/`<ul>` list items                             | shadcn `Button` / `Card` (`CardHeader`/`CardContent` composition)                                       |
| `views/SignInView.tsx`, `views/SignUpView.tsx`, `views/authShared.tsx` | `pages/SignInPage.tsx`, `pages/SignUpPage.tsx` (shared bits → `features/auth/` or `components/shared/`) |

### 4.4 Component rules applied during migration

1. **Separate data from design**: `LessonCard` receives `lesson` + `onSelect` props; it never imports Clerk, TanStack Query, or the API client. Fetching lives in hooks called from pages.
2. **Composition over prop piles**: use shadcn-style subcomponents (`CardHeader`, `CardContent`) instead of `showBadge`/`isCompact`-style flags.
3. **No premature splitting**: extract a file only when it is used in 2+ places or exceeds ~120–150 lines. Anything else stays inside its page/feature file.
4. **shadcn on demand**: only `button`, `input`, `textarea`, `card`, `badge`, `dialog` in this issue. `select`, `sheet`, `sonner`, etc. are added when a feature needs them.

## 5. Alternatives Considered

- **Scaffold-only (no migration)**: leaves `App.tsx` monolith in place; rejected — the issue asks to "update structure project", and the migration is small (≈6 files).
- **Material UI / Chakra**: prebuilt theming fights Tailwind and shadcn's copy-in model; rejected.
- **Feature folders only, no ui/layout/shared split**: `ui/` must be separate so shadcn upgrades don't mix with app code; rejected.
- **CSS Modules instead of Tailwind**: diverges from PER-96 stack decision (Tailwind + shadcn); rejected.

## 6. Cross-Cutting Concerns

- **Consistency**: API errors stay `{ error, code }`; shadcn styles only touch presentation.
- **Build**: `pnpm build` runs `tsc --noEmit && vite build` — path alias must typecheck.
- **Lint**: `pnpm lint` (web only) must stay no-worse than the current 2 known unused-symbol warnings.
- **Accessibility**: shadcn primitives ship ARIA semantics; keep native `<audio controls>` behavior in `AudioButton`.

## 7. Migration, Rollout & Testing

Order: tooling → init → install components → create folders → move files → split `App.tsx` → restyle → verify.

Verification (no test suite exists in this repo):

1. `pnpm typecheck` — clean (alias + moved imports resolve).
2. `pnpm lint` — no new warnings.
3. `pnpm --filter @english-learning/web build` — green.
4. Manual smoke test (`pnpm dev`): sign-in/sign-up render, lesson list loads, lesson detail + audio plays, answer submits.

Rollback: revert the branch — changes are additive (no DB/API/migration impact).

## 8. Open Questions & Risks

- **Network access**: `shadcn` CLI and `pnpm install` require registry access; if blocked, hand-write `components.json`, `cn()` util, and the six components from shadcn's registry.
- **Tailwind v4 vs README**: README says "Vite 6" and Tailwind; actual deps are Vite ^8 with no Tailwind — this issue makes the Tailwind claim true; README refresh is optional follow-up.
- **Auth views naming**: `views/` → `pages/` is a judgment call (routes live there); confirm during review if `features/auth/` is preferred for the sign-in/sign-up pair.
- **Risk: scope creep** — words/topics/profile folders must NOT be created empty; structure proven on `lessons` first.
