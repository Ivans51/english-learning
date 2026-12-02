import { SignUp } from "@clerk/react";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { AuthSwitcher, useClerkAppearance } from "@/features/auth/authShared";

export default function SignUpPage() {
  const appearance = useClerkAppearance();
  return (
    <main className="mx-auto w-full max-w-md">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold">Sign up</h2>
        <ThemeToggle />
      </div>
      <SignUp
        path="/sign-up"
        signInUrl="/sign-in"
        fallbackRedirectUrl="/"
        appearance={appearance}
        fallback={<p>Loading sign up…</p>}
      />
      <AuthSwitcher to="/sign-in" label="Already have an account? Sign in" />
    </main>
  );
}
