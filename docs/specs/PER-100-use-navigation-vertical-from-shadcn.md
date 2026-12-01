# [Design Doc] Use Vertical Navigation from shadcn (PER-100)

- **Author(s)**: Agent (for PER-100)
- **Date**: 2026-12-01
- **Status**: Implemented (2026-12-01)
- **Related Issues / PRs**: Linear PER-100 (Use navigation vertical from shadcn)
- **Depends on**: PER-98 (shadcn/ui + Tailwind + feature structure), PER-101 (dark theme toggle lives in the app shell)
- **Decisions**: Replace the current horizontal top nav in `AppLayout` with shadcn/ui's `Sidebar` component (vertical navigation), keeping the same four routes (`/`, `/words`, `/topics`, `/profile`); no backend/API/shared-schema changes; reuse existing `ThemeToggle` and logout control in the sidebar inset header.

## 1. Executive Summary & Problem Statement

The app shell (`apps/web/src/components/layout/AppLayout.tsx`) currently renders a horizontal `<nav>` of `NavLink`s inside a centered `max-w-3xl` column. That works on wide screens but crowds the header on small widths and gives no collapsible/icon-rail affordance. PER-98 already reserved `components/layout/` for "Sidebar/MobileBottomNav" as future additions and shipped the sidebar theme tokens in `apps/web/src/index.css`, but no sidebar component was installed. This issue closes that gap by adopting shadcn's `Sidebar` as the vertical navigation for the signed-in app shell.

The result: a left sidebar with the app logo, the four navigation items, and (on mobile) an automatic sheet drawer; the routed page content moves into a `SidebarInset` with a compact header containing the sidebar trigger, theme toggle, and logout button.

## 2. Goals & Non-Goals

### Goals

- [ ] Install shadcn's `Sidebar` component (and its registry dependencies) into `apps/web/src/components/ui/`.
- [ ] Replace the horizontal nav in `AppLayout` with a vertical `Sidebar`-based navigation driven by the existing `NAV_ITEMS`.
- [ ] Keep all four routes reachable with correct active-state highlighting.
- [ ] Preserve mobile usability via the sidebar's built-in sheet drawer.
- [ ] Keep `ThemeToggle` and "Log out" available in the signed-in shell.
- [ ] Keep `pnpm typecheck`, `pnpm lint`, and `pnpm --filter @english-learning/web build` green (no new runtime deps beyond what `shadcn add sidebar` pulls in; those are already present or added as ui files).

### Non-Goals

- Changing routes, page content, or feature code.
- Adding new navigation entries or grouping/sections beyond the existing four items.
- Persisting sidebar open/closed state to the backend or user profile (shadcn's cookie-based state is sufficient).
- Theming Clerk's own components.
- A separate `MobileBottomNav`; the sidebar's mobile sheet covers small screens.
- Re-styling individual pages for the new shell beyond adjusting the content container width.

## 3. High-Level Approach

1. Run `shadcn add sidebar`, which creates `sidebar.tsx`, `separator.tsx`, `tooltip.tsx`, `sheet.tsx`, `skeleton.tsx`, `use-mobile.ts`, and overwrites `button.tsx` with the registry's current version.
2. Rewrite `AppLayout` to wrap the shell in `SidebarProvider` + `TooltipProvider`, render a `Sidebar` (logo header, nav group, footer) and a `SidebarInset` (header with trigger/toggle/logout, main with `Outlet`).
3. Derive active state from `react-router-dom`'s `useLocation` and pass it to `SidebarMenuButton`'s `isActive`.
4. Keep `NAV_ITEMS` as the single source of truth, adding an icon per entry from `lucide-react`.

No backend, DB, or shared-schema changes.

## 4. Detailed Technical Design

### 4.1 Install the component

From `apps/web/`:

```bash
npx shadcn add sidebar -o -y
```

This adds 6 new files and overwrites `src/components/ui/button.tsx`. The overwrite only removes `text-foreground` from the `outline` variant base (hover still sets it); review the diff before committing. All registry dependencies (`button`, `separator`, `sheet`, `tooltip`, `input`, `skeleton`, `use-mobile`) are either already present or created by this command. `cn` is already re-exported from `src/lib/utils.ts`.

### 4.2 Rewrite `apps/web/src/components/layout/AppLayout.tsx`

```tsx
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useClerk } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { APP_NAME, APP_LOGO_PATH } from "@english-learning/shared";
import { BookOpen, FileText, Languages, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { TooltipProvider } from "@/components/ui/tooltip";

const NAV_ITEMS = [
  { to: "/", label: "Lessons", icon: BookOpen },
  { to: "/words", label: "Words", icon: Languages },
  { to: "/topics", label: "Topics", icon: FileText },
  { to: "/profile", label: "Profile", icon: User },
];

/** App shell: vertical sidebar navigation + routed page content. */
export function AppLayout() {
  const { signOut } = useClerk();
  const queryClient = useQueryClient();
  const location = useLocation();

  const handleSignOut = async () => {
    queryClient.clear();
    await signOut();
  };

  const isActive = (to: string) =>
    to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);

  return (
    <TooltipProvider>
      <SidebarProvider defaultOpen>
        <Sidebar collapsible="offcanvas" variant="sidebar">
          <SidebarHeader>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton size="lg" asChild>
                  <Link to="/" className="flex items-center gap-2">
                    <img
                      src={APP_LOGO_PATH}
                      alt={`${APP_NAME} logo`}
                      className="size-6 shrink-0"
                    />
                    <span className="truncate font-semibold">{APP_NAME}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarHeader>

          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>Navigation</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {NAV_ITEMS.map((item) => (
                    <SidebarMenuItem key={item.to}>
                      <SidebarMenuButton
                        asChild
                        isActive={isActive(item.to)}
                        tooltip={item.label}
                      >
                        <NavLink
                          to={item.to}
                          end={item.to === "/"}
                          className="flex items-center gap-2"
                        >
                          <item.icon className="size-4" />
                          <span>{item.label}</span>
                        </NavLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>

          <SidebarFooter>
            <p className="px-2 text-xs text-muted-foreground">
              English Learning
            </p>
          </SidebarFooter>
        </Sidebar>

        <SidebarInset>
          <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
            <SidebarTrigger />
            <div className="ml-auto flex items-center gap-2">
              <ThemeToggle />
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleSignOut()}
              >
                Log out
              </Button>
            </div>
          </header>
          <main className="flex-1 p-4 md:p-6">
            <div className="mx-auto w-full max-w-3xl">
              <Outlet />
            </div>
          </main>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
```

Notes:

- `TooltipProvider` is required because `SidebarMenuButton` with `tooltip` renders a Radix `Tooltip`.
- `SidebarProvider` supplies the context used by `Sidebar`, `SidebarTrigger`, and `useSidebar`.
- `SidebarInset` renders a `<main>`; the inner `div` keeps the existing `max-w-3xl` content width so pages do not stretch edge-to-edge on large screens.
- `collapsible="offcanvas"` keeps the sidebar fully collapsible on desktop and automatically becomes a sheet drawer on mobile (via `useIsMobile`).

### 4.3 No other file changes

- `App.tsx` keeps using `<AppLayout />` as the route element; no route changes.
- `main.tsx` already wraps the app in `ThemeProvider`; leave it.
- Auth pages (`SignInPage`, `SignUpPage`) do not use `AppLayout` and remain unchanged.
- `index.css` already defines sidebar tokens; no CSS change needed.

## 5. Alternatives Considered

- **Keep horizontal nav, just swap `NavLink`s for shadcn `NavigationMenu`**: `NavigationMenu` is designed for top-level dropdown menus, not a simple vertical link list; it would add dropdown ceremony without benefit. Rejected.
- **Hand-rolled vertical nav with Tailwind only**: loses the mobile sheet, collapsible state, keyboard shortcut, and accessibility that shadcn's `Sidebar` provides for free. Rejected.
- **`collapsible="icon"` (icon rail) instead of `offcanvas`**: keeps icons visible when collapsed but requires every item to read well as an icon and adds tooltip noise. The four items are text-heavy labels; `offcanvas` is simpler and matches the current "hidden until toggled" mental model of a top nav that disappears on scroll. Can be switched later by changing one prop.
- **Install sidebar but keep the old `max-w-3xl` outer column**: would clip the sidebar to the centered column and break the full-height layout. Rejected; the sidebar must be a sibling of the content inset inside `SidebarProvider`.

## 6. Cross-Cutting Concerns

- **Consistency**: `NAV_ITEMS` remains the single source of truth; icons added inline. Active-state logic is centralized in `AppLayout` via `useLocation`.
- **Build/Typecheck/Lint**: New imports resolve to created files; `lucide-react` is already a dependency. `button.tsx` overwrite must be reviewed. No new runtime deps.
- **Accessibility**: `SidebarTrigger` has an `sr-only` label; nav links are real anchors via `NavLink`; `SidebarMenuButton`'s `isActive` sets `data-active` for styling. Theme toggle already has `aria-label`.
- **Mobile**: `useIsMobile` switches the sidebar to a `Sheet`; verify the drawer opens/closes and focus returns.
- **Dark mode**: sidebar tokens already defined in both `:root` and `.dark`; no extra work.

## 7. Migration, Rollout & Testing

Order: install component → rewrite `AppLayout` → typecheck/lint/build → manual smoke.

Verification (no test suite exists in this repo):

1. `pnpm --filter @english-learning/web typecheck` — clean.
2. `pnpm --filter @english-learning/web lint` — no new warnings (only pre-existing `refetch`/`SubmitAnswer`).
3. `pnpm --filter @english-learning/web build` — green.
4. Manual smoke (`pnpm dev`):
   - Signed-in shell shows the sidebar on desktop with logo + four items.
   - Clicking each item navigates and highlights the active item.
   - Sidebar trigger collapses/reopens the sidebar (desktop).
   - On a narrow viewport the sidebar becomes a sheet drawer triggered by the header button.
   - Theme toggle and Log out still work.
   - Auth pages unchanged (no sidebar).

Rollback: revert `AppLayout.tsx` and the files added by `shadcn add sidebar`; `index.css` sidebar tokens remain harmless.

## 8. Open Questions & Risks

- **`button.tsx` overwrite**: `shadcn add sidebar -o` overwrites the existing button. The only diff is removing `text-foreground` from the `outline` variant base. If other components depend on that token, review before committing; otherwise accept.
- **Icon choices**: `BookOpen`, `Languages`, `FileText`, `User` from `lucide-react`. Swap freely if a different glyph reads better; no logic depends on them.
- **Cookie-based sidebar state**: `SidebarProvider` writes `sidebar_state` cookie. In strict privacy modes this may be blocked; the sidebar still works in-memory for the session.
- **Risk: layout regression**: moving from a centered column to a sidebar shell changes visual density. Keep page content in `max-w-3xl` inside the inset to minimize churn; revisit if a page looks too narrow.
- **Risk: `TooltipProvider` placement**: must wrap `SidebarProvider` (or at least the sidebar) so collapsed-icon tooltips render. If tooltips throw "must be used within TooltipProvider", move the provider higher (e.g., `main.tsx`).
