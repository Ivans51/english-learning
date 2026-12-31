import {
  ArrowRightLeft,
  Compass,
  GraduationCap,
  Languages,
  User,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { NavLink, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";

/**
 * Bottom-bar destinations. Chat is deliberately absent: it opens the global
 * chat modal from a floating button (`ChatFab`) instead of a page.
 */
export const NAV_ITEMS = [
  { to: "/translate", labelKey: "nav.translate", icon: ArrowRightLeft },
  { to: "/words", labelKey: "nav.words", icon: Languages },
  { to: "/study", labelKey: "nav.study", icon: GraduationCap },
  { to: "/discover", labelKey: "nav.discover", icon: Compass },
  { to: "/profile", labelKey: "nav.profile", icon: User },
] as const;

/**
 * Thumb-reachable navigation for phones. Hidden from `md` up, where the
 * sidebar takes over. The extra bottom padding keeps it clear of the Android
 * gesture bar (safe-area inset).
 */
export function BottomNav() {
  const { t } = useTranslation();
  const { pathname } = useLocation();

  const isActive = (to: string) =>
    to === "/words"
      ? pathname === "/" || pathname.startsWith("/words")
      : pathname.startsWith(to);

  return (
    <nav
      aria-label={t("nav.navigation")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <div className="flex h-16 items-stretch">
        {NAV_ITEMS.map((item) => {
          const active = isActive(item.to);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors active:bg-muted/60",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <item.icon className="size-5" />
              <span>{t(item.labelKey)}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
