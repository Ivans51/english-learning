import { Languages } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/locale";

/** Toggles between the two supported languages (English ⇄ Spanish). */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const current = i18n.language as Locale;
  const next: Locale = current === "es" ? "en" : "es";

  return (
    <Button
      variant="outline"
      className="h-10 px-3 text-base"
      onClick={() => void i18n.changeLanguage(next)}
      aria-label={t("language.switch")}
      title={t("language.switch")}
    >
      <Languages className="size-5" />
      {current.toUpperCase()}
    </Button>
  );
}
