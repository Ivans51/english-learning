import { Link, NavLink, Outlet } from "react-router-dom";
import { useClerk } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { APP_NAME } from "@english-learning/shared";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { Logo } from "@/components/shared/Logo";

const NAV_ITEMS = [
  { to: "/", label: "Lessons" },
  { to: "/words", label: "Words" },
  { to: "/topics", label: "Topics" },
  { to: "/profile", label: "Profile" },
];

const navClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-2 py-1 transition ${
    isActive ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted hover:text-foreground"
  }`;

/** App shell: logo/header on top, routed page content below. */
export function AppLayout() {
  const { signOut } = useClerk();
  const queryClient = useQueryClient();

  const handleSignOut = async () => {
    queryClient.clear();
    await signOut();
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Link to="/" className="flex items-center gap-2 font-semibold text-foreground">
          <Logo className="h-6 w-auto" />
        </Link>

        <nav className="order-3 flex w-full items-center gap-1 text-sm sm:order-2 sm:w-auto">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === "/"} className={navClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="order-2 flex items-center gap-2 sm:order-3">
          <ThemeToggle />
          <Button variant="outline" size="sm" onClick={() => void handleSignOut()}>
            Log out
          </Button>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  );
}
