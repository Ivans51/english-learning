import { Link, Outlet } from "react-router-dom";
import { useClerk } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { APP_NAME, APP_LOGO_PATH } from "@english-learning/shared";
import { Button } from "@/components/ui/button";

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
      <header className="flex items-center justify-between gap-2">
        <Link to="/" className="flex items-center gap-2 font-semibold">
          <img src={APP_LOGO_PATH} alt={`${APP_NAME} logo`} width={32} height={32} />
          <h1 className="text-xl">{APP_NAME}</h1>
        </Link>
        <Button variant="outline" size="sm" onClick={() => void handleSignOut()}>
          Log out
        </Button>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  );
}