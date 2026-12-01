# [Design Doc] Add Dark Theme Toggle Button (PER-101)

- **Author(s)**: Agent (for PER-101)
- **Date**: 2026-12-01
- **Status**: Proposed
- **Related Issues / PRs**: Linear PER-101 (Add dark theme button to change theme)
- **Depends on**: PER-98 (shadcn/ui + Tailwind; `.dark` CSS variables already defined in `apps/web/src/index.css`)
- **Decisions**: Frontend-only toggle using the existing `.dark` class on `<html>`, persisted in `localStorage`; no backend/profile schema change; no new dependencies (reuses `lucide-react` icons + shadcn `Button`).

## 1. Executive Summary & Problem Statement

The web app already ships a complete dark palette: `apps/web/src/index.css` defines a `.dark` block with dark CSS variables and a `@custom-variant dark` so Tailwind `dark:` utilities activate under a `.dark` ancestor. However, nothing in the app ever adds the `.dark` class to the document, so users are stuck on the light theme with no way to switch. PER-98 explicitly deferred the toggle as a non-goal ("i18n, dark-mode toggle (CSS variables support it later via shadcn themes)"). This issue closes that gap by adding a button that toggles the theme and remembers the choice.

## 2. Goals & Non-Goals

### Goals

- [ ] Add a reusable `ThemeToggle` button (sun/moon icon) that switches between light and dark.
- [ ] Apply the theme by toggling the `dark` class on `document.documentElement`, so both the CSS variables (`.dark`) and Tailwind `dark:` utilities take effect.
- [ ] Persist the choice in `localStorage` and restore it on load, with no flash of the wrong theme (inline script in `index.html`).
- [ ] Default to the OS preference (`prefers-color-scheme`) on first visit when no stored choice exists.
- [ ] Expose theme state via a React context so any component can read/toggle it.
- [ ] Keep `pnpm typecheck`, `pnpm lint`, and `pnpm --filter @english-learning/web build` green (no new runtime deps).

### Non-Goals

- Persisting the theme to the user profile / backend (would require a DB migration + shared schema + API route; out of scope for "add a button"; localStorage is sufficient and survives reloads). Can be revisited if cross-device sync is required.
- Theming Clerk's own components (SignIn/SignUp) beyond the app shell — Clerk has its own appearance system; not required for this issue.
- A three-state "system / light / dark" selector — v1 is a simple two-state toggle; system preference is only used as the initial default.
- Re-styling individual pages for dark mode beyond what the existing CSS variables and `dark:` utilities already provide.

## 3. High-Level Approach

Introduce a small theme layer:

1. `apps/web/src/lib/theme.ts` — pure helpers: resolve initial theme (stored → system → light), apply to `<html>`, storage key.
2. `apps/web/src/components/layout/ThemeProvider.tsx` — React context holding `theme` + `toggleTheme`/`setTheme`, applying the class in an effect, syncing `localStorage`.
3. `apps/web/src/components/shared/ThemeToggle.tsx` — shadcn `Button` with a `Sun`/`Moon` icon from `lucide-react`, consuming the context.
4. Wire `ThemeProvider` into `main.tsx` and render `ThemeToggle` in `AppLayout`'s header.
5. Add a no-flash inline script to `index.html` so the correct class is set before React hydrates.

No backend, DB, or shared-schema changes.

## 4. Detailed Technical Design

### 4.1 New file: `apps/web/src/lib/theme.ts`

```ts
export type Theme = "light" | "dark";
export const THEME_STORAGE_KEY = "theme";

export function getSystemTheme(): Theme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function getStoredTheme(): Theme | null {
  if (typeof window === "undefined") return null;
  const value = window.localStorage.getItem(THEME_STORAGE_KEY);
  return value === "light" || value === "dark" ? value : null;
}

export function resolveInitialTheme(): Theme {
  return getStoredTheme() ?? getSystemTheme();
}

export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === "dark") root.classList.add("dark");
  else root.classList.remove("dark");
}
```

### 4.2 New file: `apps/web/src/components/layout/ThemeProvider.tsx`

```tsx
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  THEME_STORAGE_KEY,
  applyTheme,
  resolveInitialTheme,
  type Theme,
} from "@/lib/theme";

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => resolveInitialTheme());

  useEffect(() => {
    applyTheme(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage failures (private mode, etc.)
    }
  }, [theme]);

  const setTheme = useCallback((next: Theme) => setThemeState(next), []);
  const toggleTheme = useCallback(
    () => setThemeState((prev) => (prev === "dark" ? "light" : "dark")),
    [],
  );

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within a ThemeProvider");
  return ctx;
}
```

### 4.3 New file: `apps/web/src/components/shared/ThemeToggle.tsx`

```tsx
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/layout/ThemeProvider";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={toggleTheme}
      aria-label={
        theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
      }
    >
      {theme === "dark" ? (
        <Sun className="size-4" />
      ) : (
        <Moon className="size-4" />
      )}
    </Button>
  );
}
```

### 4.4 Edit `apps/web/src/main.tsx`

Wrap the app with `ThemeProvider` (inside `BrowserRouter` so context is available to routed components; `useTheme` consumers live under it):

```tsx
import { ThemeProvider } from "@/components/layout/ThemeProvider";
// ...
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Providers>
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </Providers>
    </BrowserRouter>
  </React.StrictMode>,
);
```

### 4.5 Edit `apps/web/src/components/layout/AppLayout.tsx`

Add the toggle next to the existing "Log out" button:

```tsx
import { ThemeToggle } from "@/components/shared/ThemeToggle";
// ...
<div className="order-2 flex items-center gap-2 sm:order-3">
  <ThemeToggle />
  <Button variant="outline" size="sm" onClick={() => void handleSignOut()}>
    Log out
  </Button>
</div>;
```

### 4.6 Edit `apps/web/index.html` (no-flash)

Add an inline script in `<head>` before the module script so the correct class is applied before React paints:

```html
<script>
  (function () {
    try {
      var stored = localStorage.getItem("theme");
      var theme = stored === "light" || stored === "dark"
        ? stored
        : (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      if (theme === "dark") document.documentElement.classList.add("dark");
    } catch (e) {}
  })();
</script>
```

### 4.7 (Optional) Auth pages

`SignInPage` and `SignUpPage` do not use `AppLayout`. For consistency, optionally render `<ThemeToggle />` in a small header on those pages. Marked optional; can be added in the same PR without risk. If included, place it top-right of the page container.

### 4.8 Files touched

- Create: `apps/web/src/lib/theme.ts`
- Create: `apps/web/src/components/layout/ThemeProvider.tsx`
- Create: `apps/web/src/components/shared/ThemeToggle.tsx`
- Edit: `apps/web/src/main.tsx`
- Edit: `apps/web/src/components/layout/AppLayout.tsx`
- Edit: `apps/web/index.html`
- Optional: `apps/web/src/pages/SignInPage.tsx`, `apps/web/src/pages/SignUpPage.tsx`

No DB migration, no API/shared changes.

## 5. Alternatives Considered

- **`next-themes` / a third-party theme lib**: adds a dependency and more machinery than needed; the shadcn `.dark` class convention is already in place. Rejected to keep deps minimal and consistent with PER-98 ("install only when needed").
- **Backend-persisted theme (users.theme column + PATCH /profile)**: gives cross-device sync but requires schema migration, shared Zod update, service/route changes, and a profile UI control. The issue is titled "button to change theme", so a client-side toggle is the smallest correct solution; backend sync is a follow-up if needed.
- **Tailwind `darkMode: 'class'` config**: Tailwind v4 uses the `@custom-variant dark` already present in `index.css`; no config change needed.
- **Icon-only button without context (local state in AppLayout)**: simpler but prevents other components (e.g. settings page) from reading/toggling theme; context is cheap and forward-looking. Rejected local-only approach.

## 6. Cross-Cutting Concerns

- **Consistency**: Theme state lives in one context; `localStorage` key is centralized in `lib/theme.ts` (`"theme"`). The inline script must use the same key and resolution order.
- **Build/Typecheck/Lint**: New files are `.ts`/`.tsx` under existing path alias; no new deps. `useTheme` throws if used outside provider — acceptable, provider wraps the whole app.
- **Accessibility**: Button has an `aria-label` describing the action; icon is decorative (no alt). Keyboard activation via native `<button>`.
- **No flash**: Inline script runs synchronously in `<head>` before module load, so the first paint already has the right class.
- **SSR/SSG**: Not applicable (Vite SPA); `typeof window` guards keep helpers safe.
- **Clerk**: Clerk's own UI is not themed by this change; acceptable for v1.

## 7. Migration, Rollout & Testing

Order: create `lib/theme.ts` → `ThemeProvider` → `ThemeToggle` → wire `main.tsx` → `AppLayout` → `index.html` inline script → (optional) auth pages → verify.

Verification (no test suite exists in this repo):

1. `pnpm --filter @english-learning/web typecheck` — clean.
2. `pnpm --filter @english-learning/web lint` — no new warnings (only pre-existing `refetch`/`SubmitAnswer`).
3. `pnpm --filter @english-learning/web build` — green.
4. Manual smoke (`pnpm dev`):
   - First visit with OS dark preference → app renders dark without flash.
   - Click toggle → switches to light and back; `<html>` gains/loses `dark` class.
   - Reload → chosen theme persists.
   - Clear `localStorage` "theme" → falls back to OS preference.
   - Both signed-in (AppLayout) and, if implemented, auth pages show the button.

Rollback: revert the touched files; `.dark` CSS remains unused but harmless.

## 8. Open Questions & Risks

- **Icon choice**: `lucide-react` is already a dependency (PER-98); `Sun`/`Moon` exist. If the project prefers a different icon set, swap is trivial.
- **Clerk appearance**: If Clerk components look unstyled in dark mode, a follow-up can pass `appearance={{ baseTheme: dark }}` based on `useTheme()`. Out of scope here to avoid coupling.
- **Risk: double application**: `ThemeProvider`'s effect re-applies on mount; the inline script already set the class, so the effect is idempotent (add/remove). No flicker expected because both use the same resolution.
- **Risk: StrictMode double-invoke**: `useState` initializer runs once per mount in dev StrictMode (may run twice); `resolveInitialTheme` is pure and idempotent, so no issue.
- **Risk: storage access throws** (private browsing) — handled with try/catch; theme still works in-memory for the session.
