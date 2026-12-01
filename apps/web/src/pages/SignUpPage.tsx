import { SignUp } from "@clerk/react";
import { AuthSwitcher, hiddenFooter } from "@/features/auth/authShared";

export default function SignUpPage() {
  return (
    <main className="mx-auto w-full max-w-md">
      <h2 className="mb-4 text-xl font-semibold">Sign up</h2>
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
