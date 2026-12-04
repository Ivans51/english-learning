import { SignIn } from "@clerk/react";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/shared/LanguageSwitcher";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { AuthSwitcher, useClerkAppearance } from "@/features/auth/authShared";

export default function SignInPage() {
  const { t } = useTranslation();
  const appearance = useClerkAppearance();
  return (
    <main className="mx-auto w-full max-w-md">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold">{t("auth.signIn")}</h2>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </div>
      <SignIn
        path="/sign-in"
        signUpUrl="/sign-up"
        fallbackRedirectUrl="/"
        appearance={appearance}
        fallback={<p>{t("auth.loadingSignIn")}</p>}
      />
      <AuthSwitcher to="/sign-up" label={t("auth.noAccount")} />
    </main>
  );
}
