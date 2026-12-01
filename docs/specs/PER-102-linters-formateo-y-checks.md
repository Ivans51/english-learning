# [Plan] Linters, Formateo y Checks (PER-102)

- **Author(s)**: Agent (for PER-102)
- **Date**: 2026-12-01
- **Status**: Implemented (2026-12-01)
- **Related Issues / PRs**: Linear PER-102 (Linters, Formateo y Checks)
- **Depends on**: PER-96 (bootstrap), PER-98 (web structure), PER-99 (backend restructure)
- **Decisions**: Tooling = **Biome** (single `biome.json` at repo root) replacing ESLint + Prettier; one root script `check` = `biome check .` + `tsc --noEmit` across web/api/shared; CI via a free GitHub Actions workflow (Husky as optional local alternative).

## 1. Executive Summary & Problem Statement

The monorepo currently has **no unified quality gate**:

- Linting is web-only (`apps/web` runs `eslint .` with `@eslint/js` + `typescript-eslint` + `eslint-config-prettier`), and it is **not green** — AGENTS.md records two unused symbols (`refetch` in `App.tsx`, `SubmitAnswer` in `api.ts`).
- Formatting is split across three packages, each calling its own `prettier --write` with slightly different globs.
- `packages/shared` and `apps/api` have **no lint script at all**, so a change to a Zod schema in shared is not checked for style or common mistakes until something downstream breaks.
- There is no single command that an agent or CI can run to answer "is this repo healthy?".

PER-102 fixes this by adopting **Biome**, which replaces ESLint _and_ Prettier with one binary and one `biome.json` at the root, and by adding a root `check` script that runs Biome plus a full TypeScript typecheck (`tsc --noEmit`) over `web`, `api` and `shared`. Because `packages/shared` is source-only and consumed by both apps, a single `check` is what makes a schema change in shared fail fast in both consumers.

## 2. Goals & Non-Goals

### Goals

- [ ] Install `@biomejs/biome` once at the repo root; a single `biome.json` at the root governs every workspace.
- [ ] Biome replaces ESLint and Prettier: remove `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-config-prettier`, `globals`, `prettier` from `apps/web` and the root; delete `apps/web/eslint.config.js` and `.eslintignore`.
- [ ] Root script `check` runs Biome (`biome check .`) plus `tsc --noEmit` for web, api and shared, in that order, failing on the first error.
- [ ] Keep (and fix) per-package `lint` / `format` scripts so `pnpm --filter @english-learning/<pkg> lint|format` still works, now delegating to Biome.
- [ ] Update Turborepo tasks, the `Makefile`, `AGENTS.md` and `README.md` so documented commands match reality.
- [ ] Make `pnpm check` green: resolve the two pre-existing unused symbols and any Biome findings introduced by the migration.
- [ ] Add an optional, free GitHub Actions workflow that runs `pnpm check` (and `pnpm build`) on push/PR. Document Husky as the local-hook alternative.

### Non-Goals

- Adding a test suite (none exists; out of scope for this issue).
- Changing application behavior, routes, schemas or UI — this is a tooling/docs migration only.
- Enforcing a new code style beyond Biome's Prettier-compatible defaults; the one-time reformat is the only style change.
- Rewriting `apps/api`'s broken `start: node dist/index.js` (tracked elsewhere; dev stays `tsx watch`).
- Moving Biome config per-package — one root file is the point.

## 3. Current State (evidence)

| Area         | Today                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Lint         | `apps/web` only: `eslint .` (flat config in `apps/web/eslint.config.js`); api/shared have no lint script                      |
| Format       | root `prettier --write "**/*.{ts,tsx,json,md,yaml,yml}"`; per-package `prettier --write` with different globs                 |
| Typecheck    | `pnpm typecheck` = `turbo run typecheck` → `tsc --noEmit` per package (web/api/shared)                                        |
| Quality gate | None single command; `pnpm lint` is web-only and currently red (2 unused symbols)                                             |
| Config files | `apps/web/eslint.config.js`, `apps/web/.eslintignore`; no `.prettierrc` (Prettier defaults); no `biome.json`                  |
| Deps         | `eslint@10`, `@eslint/js`, `typescript-eslint`, `eslint-config-prettier`, `globals`, `prettier@3` (web + root + api + shared) |
| Turbo        | `lint` depends on `^build`; `typecheck` depends on `^build`; `format` has no deps                                             |
| CI/Hooks     | None (no `.github/`, no `.husky/`)                                                                                            |

Evidence gathered from `package.json` (root/web/api/shared), `turbo.json`, `apps/web/eslint.config.js`, `AGENTS.md` (lint gotcha) and the repo tree.

## 4. High-Level Approach

1. Install Biome once at the root and author a single `biome.json`.
2. Run Biome's formatter once (`biome format --write .`) to normalize the whole repo, then `biome lint --write .` for safe fixes; review the diff.
3. Remove ESLint + Prettier deps/config and re-point every `lint`/`format` script at Biome.
4. Add the root `check` script (Biome + typecheck) and update Turbo/Makefile/docs.
5. Manually fix the remaining lint findings (unused symbols, any rule violations) until `pnpm check` is green.
6. Add the optional GitHub Actions workflow (and document Husky).

No DB, API or web behavior changes.

## 5. Detailed Technical Design

### 5.1 Install Biome

Root `package.json` devDependencies:

```json
"devDependencies": {
  "turbo": "^2.11.0",
  "typescript": "^5.9.3",
  "@biomejs/biome": "^2.6.9"
}
```

Remove `prettier` from root devDeps. Biome is installed once at the root; workspaces resolve it via pnpm (`pnpm exec biome` if a per-package script needs it).

### 5.2 New file: `biome.json` (repo root)

```json
{
  "$schema": "https://biomejs.dev/schemas/2.6.9/schema.json",
  "files": {
    "includes": ["**/*.{ts,tsx,js,jsx,json,jsonc,css,md,mdx,yml,yaml}"],
    "ignore": [
      "**/node_modules",
      "**/dist",
      "**/.turbo",
      "**/drizzle",
      "**/coverage",
      "pnpm-lock.yaml",
      "neon_sdk.d.ts"
    ]
  },
  "formatter": {
    "enabled": true,
    "indentStyle": "space",
    "indentWidth": 2,
    "lineWidth": 80
  },
  "linter": {
    "enabled": true,
    "rules": {
      "recommended": true
    },
    "domains": {
      "react": "recommended"
    }
  },
  "javascript": {
    "formatter": {
      "quoteStyle": "double",
      "semicolons": "always",
      "trailingCommas": "all"
    }
  },
  "json": { "formatter": { "enabled": true } },
  "css": { "formatter": { "enabled": true } }
}
```

Notes:

- `lineWidth: 80` matches Prettier's default `printWidth` to minimize the reformat diff.
- `domains.react` enables React-specific rules (hooks exhaustive deps, etc.). If the migration turns out too noisy, downgrade to `"none"` and re-enable incrementally.
- `drizzle/` and build output are ignored so generated SQL and `dist/` are never touched.
- Markdown/JSON/YAML formatting is enabled, replacing the root Prettier glob.

### 5.3 Root scripts (`package.json`)

```json
"scripts": {
  "build": "turbo run build",
  "dev": "turbo run dev",
  "check": "biome check . && pnpm typecheck",
  "lint": "biome lint .",
  "format": "biome format --write .",
  "format:check": "biome format .",
  "typecheck": "turbo run typecheck",
  "db:generate": "pnpm --filter @english-learning/api db:generate",
  "db:migrate": "pnpm --filter @english-learning/api db:migrate",
  "db:seed": "pnpm --filter @english-learning/api db:seed",
  "smoke": "pnpm --filter @english-learning/api smoke"
}
```

`check` runs Biome (lint + format check + organize imports) over the whole repo, then `pnpm typecheck` (= `turbo run typecheck` = `tsc --noEmit` in web, api and shared). Biome runs first so cheap failures surface before the slower typecheck.

### 5.4 Per-package scripts

`apps/web/package.json`:

```json
"scripts": {
  "dev": "vite",
  "build": "tsc --noEmit && vite build",
  "preview": "vite preview",
  "typecheck": "tsc --noEmit",
  "lint": "biome lint .",
  "format": "biome format --write ."
}
```
Remove `eslint`/`prettier` from devDependencies: `@eslint/js`, `eslint`, `eslint-config-prettier`, `globals`, `typescript-eslint`, `prettier`.

`apps/api/package.json`:

```json
"lint": "biome lint .",
"format": "biome format --write ."
```
Remove `prettier` from devDependencies. Keep `typecheck`, `build`, `dev`, `db:*`, `smoke`.

`packages/shared/package.json`:

```json
"lint": "biome lint .",
"format": "biome format --write ."
```
Remove `prettier` (not currently a dep here, but add biome-aware scripts). Keep `typecheck`.

Per-package scripts resolve `biome` via pnpm's workspace node_modules; if a filter invocation can't find the binary, invoke `pnpm exec biome` instead (noted in rollout).

### 5.5 Remove ESLint + Prettier

- Delete `apps/web/eslint.config.js` and `apps/web/.eslintignore`.
- Remove all ESLint/Prettier entries from `apps/web/package.json` devDependencies (listed in §5.4).
- Remove `prettier` from root and `apps/api` devDependencies.
- `pnpm install` to update the lockfile.

### 5.6 Turborepo (`turbo.json`)

```json
{
  "$schema": "https://turbo.build/schema.json",
  "globalDependencies": ["**/.env.*local", "biome.json"],
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**", ".next/**", "!.next/cache/**"]
    },
    "dev": { "cache": false, "persistent": true },
    "lint": { "dependsOn": [] },
    "typecheck": { "dependsOn": ["^build"] },
    "format": {}
  }
}
```

`lint` no longer depends on `^build` (Biome needs no build artifacts). `biome.json` is a global dependency so cache invalidates on config change. `check` is a root script, not a turbo task.

### 5.7 Makefile

```makefile
check: ## Run Biome + typecheck for all workspaces
	pnpm check

lint: ## Lint all workspaces (Biome)
	pnpm lint

format: ## Format all workspaces (Biome)
	pnpm format
```

Keep existing `typecheck`, `build`, `dev`, `db-*`, `smoke`, `clean` targets. Update `help` (auto-generated from `##` comments).

### 5.8 Docs

`AGENTS.md`:

- Commands: replace the ESLint/Prettier lines with Biome:
  - Lint: `pnpm lint` (Biome, whole monorepo) or `pnpm --filter @english-learning/<pkg> lint`.
  - Format: `pnpm format` / per-package `format`.
  - Check: `pnpm check` (Biome + `tsc --noEmit` for web/api/shared).
- Gotchas: remove "Lint is web-only and currently reports 2 unused symbols…"; replace with "Biome is the single linter/formatter; `pnpm check` must be green before pushing. The two legacy unused symbols are removed during this migration."
- Note shared has no build step (unchanged).

`README.md`:

- Tooling row: "pnpm workspaces, Turborepo, Makefile, **Biome**, TypeScript" (drop ESLint/Prettier).
- Quality checks block: `make check` / `pnpm check`, `make lint`, `make format`, and clarify `make typecheck`.

### 5.9 Resolve pre-existing lint findings

During migration, Biome will flag:

- Unused `refetch` in `apps/web/src/App.tsx` (or wherever it lives after the PER-99/PER-98 moves) — remove the binding or wire it to a refetch action.
- Unused `SubmitAnswer` type import in `apps/web/src/features/lessons/components/AnswerForm.tsx` (or `lib/api.ts` per the stale AGENTS.md note) — remove the unused import; keep `submitAnswerSchema`.

Plus any Biome findings from `recommended` + `domains.react`. Triage each: fix the code when trivial (preferred), otherwise justify a scoped `biome-ignore` comment with a reason. Goal: `pnpm check` green with **no** ignored rules left undocumented.

### 5.10 Optional CI: GitHub Actions

New file `.github/workflows/check.yml`:

```yaml
name: check
on:
  push:
    branches: [delvelop, main]
  pull_request:
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 9.15.0 }
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm check
      - run: pnpm build
```

Runs on every push/PR; free for public repos, counts against Actions minutes otherwise.

### 5.11 Optional local hooks: Husky

Alternative to CI for developers who want a pre-commit gate:

- Add `husky` (and optionally `lint-staged`) to root devDeps.
- `pnpm exec husky init`, then `.husky/pre-commit` runs `pnpm check` (or `pnpm exec lint-staged` with `biome check --write` on staged files).
- Document as opt-in; CI remains the source of truth. Husky is heavier (extra dep + hook install) and can block commits on slow typechecks — hence "optional".

### 5.12 Files touched

Create:

- `biome.json` (root)
- `.github/workflows/check.yml` (optional, §5.10)

Edit:

- `package.json` (root) — deps + scripts
- `apps/web/package.json` — scripts + remove eslint/prettier deps
- `apps/api/package.json` — scripts + remove prettier
- `packages/shared/package.json` — scripts
- `turbo.json`
- `Makefile`
- `AGENTS.md`
- `README.md`

Delete:

- `apps/web/eslint.config.js`
- `apps/web/.eslintignore`

One-time (not tracked as source edits, but part of rollout):

- Reformat the whole repo with `biome format --write .`
- Apply safe lint fixes with `biome lint --write .`
- Remove the two unused symbols (§5.9)

No DB migration, no API/shared schema changes.

## 6. Alternatives Considered

- **Keep ESLint + Prettier** (status quo): two tools, five plugins, config drift, slow. Rejected — the issue exists precisely to remove that friction.
- **ESLint flat config + Prettier, better tuned**: still two tools and a plugin matrix; no single binary. Rejected.
- **Biome only on `apps/web`**: leaves api/shared unlinted, defeating the "change a Zod field, get warned everywhere" goal. Rejected — root config is the point.
- **Husky as the primary gate instead of CI**: local hooks are skipped with `--no-verify` and don't protect `main` from other contributors. Rejected as primary; offered as opt-in (§5.11).
- **`oxlint` + Prettier**: faster lint, but still two tools and no built-in formatter parity. Rejected in favor of Biome's single-tool simplicity.
- **Add a dedicated `check` turbo task**: would cache Biome results per-package, but Biome is already millisecond-fast and a root script is simpler and matches the issue's wording ("script en el package.json de la raíz llamado check"). Rejected; root script only.

## 7. Cross-Cutting Concerns

- **Consistency**: one `biome.json` at root; all workspaces inherit it. No per-package overrides unless a specific rule proves wrong for one app (documented in `biome.json` `overrides` if needed).
- **Formatting parity**: `lineWidth: 80` + Prettier-compatible defaults keep the one-time reformat diff reviewable; do not mix style changes with feature work in the same PR.
- **Source-only shared**: `packages/shared` has no build step; Biome lints its `.ts` directly and `tsc --noEmit` typechecks it. Both are part of `check`.
- **API has no lint today**: adding Biome to api is purely additive; expect some findings in `src/modules/**` to fix (unused, import order).
- **Build/Typecheck**: `pnpm build` (`turbo run build`) must stay green; Biome must not touch `dist/`, `drizzle/` or `.turbo/` (ignored).
- **Lint green**: after migration, `pnpm lint` and `pnpm check` must be green; the two legacy unused symbols are removed, not ignored.
- **Accessibility/UX**: not affected (tooling only).
- **Secrets/CI**: the workflow uses no secrets (`pnpm check`/`build` need none); env-dependent tests are not run in CI (none exist).

## 8. Migration, Rollout & Testing

Order:

1. Add `@biomejs/biome` to root devDeps; `pnpm install`.
2. Create `biome.json` (§5.2).
3. Run `pnpm exec biome format --write .` then `pnpm exec biome lint --write .`; review and commit the reformat as its own commit.
4. Remove ESLint/Prettier deps and config (§5.5); update scripts (§5.3, §5.4).
5. Update `turbo.json`, `Makefile`, `AGENTS.md`, `README.md` (§5.6–§5.8).
6. Fix remaining findings, including the two unused symbols (§5.9).
7. Add CI workflow / document Husky (§5.10–§5.11).
8. Verify.

Verification (no test suite exists in this repo):

1. `pnpm install --frozen-lockfile` — clean (lockfile updated once).
2. `pnpm lint` — clean (Biome, whole monorepo).
3. `pnpm format:check` (or `biome format .`) — no diffs.
4. `pnpm typecheck` — clean (3/3 packages).
5. `pnpm check` — clean (Biome + typecheck).
6. `pnpm build` — clean (api `tsc`, web `vite build`).
7. `pnpm smoke` — still 19/19 (tooling must not affect runtime).
8. Manual: `pnpm --filter @english-learning/web lint` and `... format` work from a package dir; `make check`, `make lint`, `make format` work.
9. (Optional) Push to a branch and confirm the GitHub Actions workflow runs green.

Rollback: revert the migration commit(s); ESLint/Prettier config and deps are restored from git. The reformat commit can be reverted independently if the style change is unwanted (Biome config can be dropped without touching app code).

### Results (2026-12-01)

| Check                                      | Result                                          |
| ------------------------------------------ | ----------------------------------------------- |
| `pnpm check`                               | clean — Biome + `tsc --noEmit` (web/api/shared) |
| `pnpm lint`                                | clean — 115 files, no findings                  |
| `pnpm format:check`                        | clean — no diffs                                |
| `pnpm build`                               | clean — api `tsc`, web `vite build`             |
| `pnpm smoke`                               | 19/19 checks pass                               |
| `make check` / `make lint` / `make format` | working                                         |
| Per-package `lint` (web/api/shared)        | working                                         |

## 9. Open Questions & Risks

- **Scope of Biome findings**: enabling `recommended` + `domains.react` on ~40 existing files may surface more than the two known unused symbols (import order, exhaustive deps, `any`, non-null assertions). Triage effort is the main risk; plan a dedicated "fix lint" commit and, if needed, land Biome with `recommended` only first and enable the React domain in a follow-up.
- **CSS formatting vs. Tailwind v4**: Biome's CSS formatter must not mangle `@import "tailwindcss"`, `@theme`, `@custom-variant` in `apps/web/src/index.css`. If it does, exclude `**/*.css` from formatting (lint only) and document the exception.
- **Markdown formatting**: Biome formatting `.md` could reflow the specs in `docs/specs/`. If undesirable, drop `md`/`mdx` from `files.includes` (keep them linted as text or ignored).
- **Per-package binary resolution**: if `pnpm --filter web lint` cannot find `biome`, switch those scripts to `pnpm exec biome …` (or install `@biomejs/biome` in each package). Decide during rollout; root invocation is the primary path.
- **Husky vs. CI**: if both are enabled, developers may see double runs; keep Husky opt-in and document that CI is authoritative.
- **Lockfile churn**: removing several devDeps and adding Biome changes `pnpm-lock.yaml` substantially; review the diff to ensure no unintended version bumps.
- **AGENTS.md staleness**: the "2 unused symbols" gotcha and command list must be updated in the same PR or docs drift from reality again.
