import { useClerk } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { FileText, Languages, MessageCircle, User } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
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

const NAV_ITEMS = [
  { to: "/words", labelKey: "nav.words", icon: Languages },
  { to: "/topics", labelKey: "nav.topics", icon: FileText },
  { to: "/chat", labelKey: "nav.chat", icon: MessageCircle },
  { to: "/profile", labelKey: "nav.profile", icon: User },
] as const;

/** App shell: vertical sidebar navigation + routed page content. */
export function AppLayout() {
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
                  <Logo className="h-auto w-32" />
                </Link>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarHeader>

          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>{t("nav.navigation")}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {NAV_ITEMS.map((item) => (
                    <SidebarMenuItem key={item.to}>
                      <SidebarMenuButton
                        asChild
                        isActive={isActive(item.to)}
                        tooltip={t(item.labelKey)}
                      >
                        <NavLink
                          to={item.to}
                          className="flex items-center gap-2"
                        >
                          <item.icon className="size-4" />
                          <span>{t(item.labelKey)}</span>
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
              {t("app.name")}
            </p>
          </SidebarFooter>
        </Sidebar>

        <SidebarInset>
          <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
            <SidebarTrigger />
            <div className="ml-auto flex items-center gap-2">
              <LanguageSwitcher />
              <ThemeToggle />
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleSignOut()}
              >
                {t("nav.logout")}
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
