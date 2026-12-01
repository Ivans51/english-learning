import { SignUp } from "@clerk/react";
import { AuthSwitcher, hiddenFooter } from "@/features/auth/authShared";
import { ThemeToggle } from "@/components/shared/ThemeToggle";

export default function SignUpPage() {
  return (
    <main className="mx-auto w-full max-w-md">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold">Sign up</h2>
        <ThemeToggle />
      </div>
      <SignUp
        path="/sign-up"
        signInUrl="/sign-in"
        forceRedirectUrl="/"
        appearance={hiddenFooter}
        fallback={<p>Loading sign up…</p>}
      />
      <AuthSwitcher to="/sign-in" label="Already have an account? Sign in" />
    </main>
  );
}
