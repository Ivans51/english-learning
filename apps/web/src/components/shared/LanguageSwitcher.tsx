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
      size="sm"
      onClick={() => void i18n.changeLanguage(next)}
      aria-label={t("language.switch")}
      title={t("language.switch")}
    >
      <Languages className="size-4" />
      {current.toUpperCase()}
    </Button>
  );
}
