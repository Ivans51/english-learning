import { SignIn } from "@clerk/react";
import { AuthSwitcher, hiddenFooter } from "./authShared";

export default function SignInView() {
  return (
    <main style={{ padding: 24, maxWidth: 420, margin: "0 auto" }}>
      <h1 style={{ marginBottom: 16 }}>Sign in</h1>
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
