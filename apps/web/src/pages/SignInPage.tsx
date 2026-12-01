import { SignIn } from "@clerk/react";
import { AuthSwitcher, hiddenFooter } from "@/features/auth/authShared";
import { ThemeToggle } from "@/components/shared/ThemeToggle";

export default function SignInPage() {
  return (
    <main className="mx-auto w-full max-w-md">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold">Sign in</h2>
        <ThemeToggle />
      </div>
      <SignIn
        path="/sign-in"
        signUpUrl="/sign-up"
        forceRedirectUrl="/"
        appearance={hiddenFooter}
        fallback={<p>Loading sign in…</p>}
      />
      <AuthSwitcher to="/sign-up" label="Don't have an account? Sign up" />
    </main>
  );
}
