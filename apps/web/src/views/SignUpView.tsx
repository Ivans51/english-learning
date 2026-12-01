import { SignUp } from "@clerk/react";
import { AuthSwitcher, hiddenFooter } from "./authShared";

export default function SignUpView() {
  return (
    <main style={{ padding: 24, maxWidth: 420, margin: "0 auto" }}>
      <h1 style={{ marginBottom: 16 }}>Sign up</h1>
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
