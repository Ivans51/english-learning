import { KeyRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

/**
 * Empty state shown when the signed-in user has no active AI provider. The
 * primary action sends them straight to the provider settings on /profile.
 */
export function ProviderRequiredState() {
  const { t } = useTranslation();

  return (
    <div
      className="rounded-lg border border-indigo-200 bg-indigo-50/60 p-4 text-base dark:border-indigo-900/60 dark:bg-indigo-950/30"
      role="status"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 rounded-full bg-indigo-100 p-2 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-200">
          <KeyRound className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 space-y-3">
          <div className="space-y-1">
            <p className="font-medium">{t("aiProviderRequired.title")}</p>
            <p className="text-muted-foreground">
              {t("aiProviderRequired.body")}
            </p>
          </div>
          <Button
            asChild
            className="h-11 bg-indigo-600 px-4 text-base text-white hover:bg-indigo-700"
          >
            <Link to="/profile#providers">{t("aiProviderRequired.cta")}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
