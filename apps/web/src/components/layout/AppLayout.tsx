import { useClerk, useUser } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronsUpDown, LogOut, User } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { BottomNav, CORE_NAV_ITEMS } from "@/components/layout/BottomNav";
import { LanguageSwitcher } from "@/components/shared/LanguageSwitcher";
import { Logo, LogoMark } from "@/components/shared/Logo";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useStudyQueue } from "@/features/study/hooks/useStudy";
import { studyQueueProgress } from "@/features/study/study.helpers";
import { cn } from "@/lib/utils";

function routeLabelKey(pathname: string) {
  if (pathname.startsWith("/discover") || pathname.startsWith("/topics")) {
    return "nav.discover";
  }
  if (pathname.startsWith("/words")) return "nav.words";
  if (pathname.startsWith("/study")) return "nav.study";
  if (pathname.startsWith("/profile")) return "nav.profile";
  return "nav.translate";
}

/** App shell: sidebar on desktop, bottom navigation on phones. */
export function AppLayout() {
  const { t } = useTranslation();
  const location = useLocation();

  const isActive = (to: string) =>
    to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);

  // Study is a focused, full-screen experience on phones: hide the global
  // header and bottom navigation on that route below md.
  const isStudy = location.pathname.startsWith("/study");

  return (
    <TooltipProvider>
      <SidebarProvider
        defaultOpen
        style={{ "--sidebar-width": "16rem" } as { [key: string]: string }}
      >
        <AppSidebar isActive={isActive} />

        <SidebarInset>
          <header
            className={cn(
              "flex h-14 shrink-0 items-center gap-2 border-b border-border/50 px-4 sm:px-6",
              isStudy && "hidden md:flex",
            )}
          >
            <div className="flex min-w-0 items-center gap-2">
              <SidebarTrigger className="size-9 rounded-lg text-muted-foreground hover:bg-accent/50 hover:text-foreground" />
              <span className="hidden h-4 w-px shrink-0 bg-border/70 sm:block" />
              <span className="truncate text-sm font-medium text-muted-foreground">
                {t(routeLabelKey(location.pathname))}
              </span>
            </div>
            <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
              <LanguageSwitcher />
              <ThemeToggle />
            </div>
          </header>
          <main
            className={cn(
              "flex-1 px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-28 md:p-6 md:pb-8",
              isStudy && "flex min-h-0 flex-col p-0 md:block md:p-6 md:pb-8",
            )}
          >
            <div
              className={cn(
                "mx-auto w-full max-w-3xl",
                isStudy && "flex min-h-0 flex-1 flex-col md:block",
              )}
            >
              <Outlet />
            </div>
          </main>
        </SidebarInset>

        {!isStudy && <BottomNav />}
      </SidebarProvider>
    </TooltipProvider>
  );
}

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Navigation side panel. Collapses to an icon rail on desktop; on phones it
 * lives in an offcanvas sheet, so every link closes the sheet before the route
 * changes underneath it.
 */
function AppSidebar({ isActive }: { isActive: (to: string) => boolean }) {
  const { t } = useTranslation();
  const { signOut } = useClerk();
  const { user } = useUser();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { isMobile, setOpenMobile, state } = useSidebar();
  const { data: queue } = useStudyQueue();

  const isCollapsed = !isMobile && state === "collapsed";
  const progress = queue ? studyQueueProgress(queue) : null;
  const dueCount = progress?.dueCount ?? 0;

  const email =
    user?.primaryEmailAddress?.emailAddress ??
    user?.emailAddresses?.[0]?.emailAddress ??
    "";
  const fullName =
    user?.fullName ??
    [user?.firstName, user?.lastName].filter(Boolean).join(" ");
  const shortName =
    user?.firstName ||
    fullName.split(/\s+/).filter(Boolean)[0] ||
    user?.username ||
    email.split("@")[0] ||
    t("nav.account");
  const initials = getInitials(fullName || shortName);

  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  const handleSignOut = async () => {
    closeOnMobile();
    queryClient.clear();
    await signOut();
  };

  const handleProfileNavigate = () => {
    closeOnMobile();
    navigate("/profile");
  };

  const renderNavLink = (item: (typeof CORE_NAV_ITEMS)[number]) => {
    const active = isActive(item.to);
    const showDue = item.to === "/study" && dueCount > 0;
    return (
      <SidebarMenuItem key={item.to}>
        <SidebarMenuButton
          asChild
          isActive={active}
          tooltip={t(item.labelKey)}
          className={cn(
            "relative h-11 rounded-lg px-3 py-2.5 text-[0.9375rem] font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
            "before:absolute before:top-1/2 before:left-0 before:h-5 before:w-[3px] before:-translate-y-1/2 before:rounded-r-full before:bg-primary before:opacity-0 before:transition-opacity",
            "data-[active=true]:bg-sidebar-accent data-[active=true]:font-semibold data-[active=true]:text-sidebar-accent-foreground data-[active=true]:before:opacity-100",
          )}
        >
          <NavLink
            to={item.to}
            className="flex items-center gap-3"
            onClick={closeOnMobile}
          >
            <item.icon
              className={cn(
                "size-4 shrink-0",
                active ? "text-primary" : "text-muted-foreground",
              )}
            />
            <span className="truncate group-data-[collapsible=icon]:sr-only">
              {t(item.labelKey)}
            </span>
            {showDue && (
              <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary/10 px-1.5 text-[11px] font-semibold leading-none text-primary tabular-nums group-data-[collapsible=icon]:hidden">
                {dueCount}
              </span>
            )}
          </NavLink>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  return (
    <Sidebar collapsible="icon" variant="sidebar">
      <SidebarHeader className="p-4 group-data-[collapsible=icon]:p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <Link
              to="/"
              className={cn(
                "flex items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                isCollapsed ? "justify-center" : "w-full",
              )}
              onClick={closeOnMobile}
            >
              {isCollapsed ? (
                <LogoMark className="size-8" />
              ) : (
                <Logo className="h-auto w-40" />
              )}
            </Link>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup className="px-2 py-3">
          <SidebarMenu className="gap-1">
            {CORE_NAV_ITEMS.map(renderNavLink)}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="gap-3 p-2">
        {progress && !isCollapsed && (
          <div className="space-y-2 px-2 pt-1">
            <p className="text-xs font-medium text-muted-foreground">
              {t("nav.dailyGoal", {
                reviewed: progress.reviewedToday,
                limit: progress.dailyLimit,
              })}
            </p>
            <div
              className="h-[3px] overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={progress.dailyLimit}
              aria-valuenow={progress.cappedReviewed}
              aria-label={t("study.progress.progressAria")}
            >
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </div>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={t("nav.accountMenu")}
              title={shortName}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left outline-none transition-colors hover:bg-sidebar-accent/70 focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                isCollapsed && "mx-auto size-8 justify-center p-0",
                isActive("/profile") && "bg-sidebar-accent/60",
              )}
            >
              {user?.imageUrl ? (
                <img
                  src={user.imageUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="size-8 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span
                  aria-hidden
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary"
                >
                  {initials || <User className="size-4" />}
                </span>
              )}
              {!isCollapsed && (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-sidebar-foreground">
                      {shortName}
                    </span>
                    {email && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {email}
                      </span>
                    )}
                  </span>
                  <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
                </>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            align="start"
            sideOffset={8}
            className="w-56"
          >
            <DropdownMenuItem onSelect={handleProfileNavigate}>
              <User className="size-4" />
              {t("nav.profile")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => void handleSignOut()}
            >
              <LogOut className="size-4" />
              {t("nav.logout")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
