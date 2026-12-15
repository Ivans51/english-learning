import { useClerk } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { BottomNav, NAV_ITEMS } from "@/components/layout/BottomNav";
import { LanguageSwitcher } from "@/components/shared/LanguageSwitcher";
import { Logo } from "@/components/shared/Logo";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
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
  useSidebar,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ChatProvider } from "@/features/chat/ChatProvider";
import { ChatFab } from "@/features/chat/components/ChatFab";
import { cn } from "@/lib/utils";

/** App shell: sidebar on desktop, bottom navigation on phones. */
export function AppLayout() {
  return (
    <ChatProvider>
      <AppShell />
    </ChatProvider>
  );
}

function AppShell() {
  const { t } = useTranslation();
  const { signOut } = useClerk();
  const queryClient = useQueryClient();
  const location = useLocation();

  const handleSignOut = async () => {
    queryClient.clear();
    await signOut();
  };

  const isActive = (to: string) =>
    to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);

  // Training is a focused, full-screen experience on phones: hide the global
  // header, bottom navigation and chat button on that route below md.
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
              "flex h-16 shrink-0 items-center gap-2 border-b px-4",
              isStudy && "hidden md:flex",
            )}
          >
            <SidebarTrigger className="min-h-10 min-w-10" />
            <div className="ml-auto flex items-center gap-2">
              <LanguageSwitcher />
              <ThemeToggle />
              <Button
                variant="outline"
                className="h-10 px-3 text-base"
                onClick={() => void handleSignOut()}
              >
                {t("nav.logout")}
              </Button>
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
        <div className={cn(isStudy && "hidden md:block")}>
          <ChatFab />
        </div>
      </SidebarProvider>
    </TooltipProvider>
  );
}

/**
 * Navigation side panel. On phones it lives in an offcanvas sheet, so every
 * link closes the sheet before the route changes underneath it.
 */
function AppSidebar({ isActive }: { isActive: (to: string) => boolean }) {
  const { t } = useTranslation();
  const { isMobile, setOpenMobile } = useSidebar();

  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  const renderNavLink = (item: (typeof NAV_ITEMS)[number]) => (
    <SidebarMenuItem key={item.to}>
      <SidebarMenuButton
        asChild
        isActive={isActive(item.to)}
        tooltip={t(item.labelKey)}
        className="min-h-11"
      >
        <NavLink
          to={item.to}
          className="flex items-center gap-2.5"
          onClick={closeOnMobile}
        >
          <item.icon className="size-5" />
          <span className="text-base">{t(item.labelKey)}</span>
        </NavLink>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );

  return (
    <Sidebar collapsible="offcanvas" variant="sidebar">
      <SidebarHeader className="p-4">
        <SidebarMenu>
          <SidebarMenuItem>
            <Link to="/" className="block w-full" onClick={closeOnMobile}>
              <Logo className="h-auto w-40" />
            </Link>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-sm">
            {t("nav.navigation")}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{NAV_ITEMS.map(renderNavLink)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <p className="px-2 text-sm text-muted-foreground">{t("app.name")}</p>
      </SidebarFooter>
    </Sidebar>
  );
}
