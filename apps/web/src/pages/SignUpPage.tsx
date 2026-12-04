import { SignUp } from "@clerk/react";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/shared/LanguageSwitcher";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { AuthSwitcher, useClerkAppearance } from "@/features/auth/authShared";

export default function SignUpPage() {
  const { t } = useTranslation();
  const appearance = useClerkAppearance();
  return (
    <main className="mx-auto w-full max-w-md">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold">{t("auth.signUp")}</h2>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </div>
      <SignUp
        path="/sign-up"
        signInUrl="/sign-in"
        fallbackRedirectUrl="/"
        appearance={appearance}
        fallback={<p>{t("auth.loadingSignUp")}</p>}
      />
      <AuthSwitcher to="/sign-in" label={t("auth.haveAccount")} />
    </main>
  );
}
