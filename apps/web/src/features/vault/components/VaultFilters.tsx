import {
  type LinguisticType,
  linguisticTypeSchema,
  type VaultMastery,
} from "@english-learning/shared";
import { Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { VAULT_MASTERY_BANDS } from "../vault.helpers";

export type VaultStatusFilter = "active" | "archived";

export function VaultFilters({
  q,
  onQChange,
  type,
  onTypeChange,
  mastery,
  onMasteryChange,
  status,
  onStatusChange,
}: {
  q: string;
  onQChange: (value: string) => void;
  type: LinguisticType | undefined;
  onTypeChange: (value: LinguisticType | undefined) => void;
  mastery: VaultMastery | undefined;
  onMasteryChange: (value: VaultMastery | undefined) => void;
  status: VaultStatusFilter;
  onStatusChange: (value: VaultStatusFilter) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(q);

  useEffect(() => {
    const timer = window.setTimeout(() => onQChange(draft.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [draft, onQChange]);

  const hasFilters = Boolean(q || type || mastery || status !== "active");

  const clear = () => {
    setDraft("");
    onQChange("");
    onTypeChange(undefined);
    onMasteryChange(undefined);
    onStatusChange("active");
  };

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t("vault.searchPlaceholder")}
          aria-label={t("vault.searchAria")}
          className="h-12 pr-10 pl-10 text-base"
        />
        {draft && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute top-1/2 right-1.5 size-9 -translate-y-1/2 rounded-full"
            aria-label={t("vault.clearSearch")}
            onClick={() => {
              setDraft("");
              onQChange("");
            }}
          >
            <X className="size-4" />
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={type ?? "all"}
          onValueChange={(value) =>
            onTypeChange(
              value === "all" ? undefined : (value as LinguisticType),
            )
          }
        >
          <SelectTrigger
            aria-label={t("vault.typeFilterAria")}
            className="h-11 min-w-0 flex-1 text-base sm:w-44 sm:flex-none"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("vault.allTypes")}</SelectItem>
            {linguisticTypeSchema.options.map((option) => (
              <SelectItem key={option} value={option}>
                {t(`linguistic.types.${option}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={mastery ?? "all"}
          onValueChange={(value) =>
            onMasteryChange(
              value === "all" ? undefined : (value as VaultMastery),
            )
          }
        >
          <SelectTrigger
            aria-label={t("vault.masteryFilterAria")}
            className="h-11 min-w-0 flex-1 text-base sm:w-40 sm:flex-none"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("vault.allMastery")}</SelectItem>
            {VAULT_MASTERY_BANDS.map((band) => (
              <SelectItem key={band} value={band}>
                {t(`vault.mastery.${band}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex rounded-full border bg-card p-1">
          {(["active", "archived"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={status === option}
              onClick={() => onStatusChange(option)}
              className={
                status === option
                  ? "rounded-full bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground shadow-xs"
                  : "rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted"
              }
            >
              {t(`vault.status.${option}`)}
            </button>
          ))}
        </div>

        {hasFilters && (
          <Button
            type="button"
            variant="ghost"
            className="h-11 px-3 text-sm"
            onClick={clear}
          >
            {t("vault.clearFilters")}
          </Button>
        )}
      </div>
    </div>
  );
}
