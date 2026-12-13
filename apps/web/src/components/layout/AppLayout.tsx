import { useClerk } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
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
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ChatProvider, useChatModal } from "@/features/chat/ChatProvider";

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
  const { openChat } = useChatModal();
  const queryClient = useQueryClient();
  const location = useLocation();

  const handleSignOut = async () => {
    queryClient.clear();
    await signOut();
  };

  const isActive = (to: string) =>
    to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);

  const renderNavLink = (item: (typeof NAV_ITEMS)[number]) => (
    <SidebarMenuItem key={item.to}>
      <SidebarMenuButton
        asChild
        isActive={isActive(item.to)}
        tooltip={t(item.labelKey)}
        className="min-h-11"
      >
        <NavLink to={item.to} className="flex items-center gap-2.5">
          <item.icon className="size-5" />
          <span className="text-base">{t(item.labelKey)}</span>
        </NavLink>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );

  return (
    <TooltipProvider>
      <SidebarProvider
        defaultOpen
        style={{ "--sidebar-width": "16rem" } as { [key: string]: string }}
      >
        <Sidebar collapsible="offcanvas" variant="sidebar">
          <SidebarHeader className="p-4">
            <SidebarMenu>
              <SidebarMenuItem>
                <Link to="/" className="block w-full">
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
                <SidebarMenu>
                  {NAV_ITEMS.slice(0, 3).map(renderNavLink)}
                  {/* Chat is a modal, not a page — keep it after Topics. */}
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      tooltip={t("nav.chat")}
                      aria-keyshortcuts="Control+K Meta+K"
                      className="min-h-11"
                      onClick={openChat}
                    >
                      <MessageCircle className="size-5" />
                      <span className="text-base">{t("nav.chat")}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  {NAV_ITEMS.slice(3).map(renderNavLink)}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>

          <SidebarFooter>
            <p className="px-2 text-sm text-muted-foreground">
              {t("app.name")}
            </p>
          </SidebarFooter>
        </Sidebar>

        <SidebarInset>
          <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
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
          <main className="flex-1 px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-28 md:p-6 md:pb-8">
            <div className="mx-auto w-full max-w-3xl">
              <Outlet />
            </div>
          </main>
        </SidebarInset>

        <BottomNav />
      </SidebarProvider>
    </TooltipProvider>
  );
}
