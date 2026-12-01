import { SignIn } from "@clerk/react";
import { AuthSwitcher, hiddenFooter } from "@/features/auth/authShared";

export default function SignInPage() {
  return (
    <main className="mx-auto w-full max-w-md">
      <h2 className="mb-4 text-xl font-semibold">Sign in</h2>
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
