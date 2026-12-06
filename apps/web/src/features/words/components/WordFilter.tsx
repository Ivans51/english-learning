import type { Category } from "@english-learning/shared";
import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { CategorySelect } from "@/features/words/components/CategorySelect";
import { cn } from "@/lib/utils";

export type Scope = "all" | "official" | "mine";

const SCOPE_OPTIONS: Array<{ value: Scope; labelKey: string }> = [
  { value: "all", labelKey: "words.scope.all" },
  { value: "official", labelKey: "words.scope.official" },
  { value: "mine", labelKey: "words.scope.mine" },
];

/**
 * Compact filter bar: debounced search + category select + scope + "hide
 * translation" toggle, all on one row. The debounce lives here so callers can
 * hand over a plain `useState` setter (stable identity) without worrying about
 * effect loops.
 */
export function WordFilter({
  categories,
  selected,
  onSelect,
  search,
  onSearch,
  scope,
  onScope,
  hideTranslation,
  onHideTranslation,
  hideMastered,
  onHideMastered,
}: {
  categories: Category[];
  selected: string;
  onSelect: (slug: string) => void;
  search: string;
  onSearch: (value: string) => void;
  scope: Scope;
  onScope: (scope: Scope) => void;
  hideTranslation: boolean;
  onHideTranslation: (value: boolean) => void;
  hideMastered: boolean;
  onHideMastered: (value: boolean) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(search);

  useEffect(() => {
    const timer = setTimeout(() => onSearch(draft), 300);
    return () => clearTimeout(timer);
  }, [draft, onSearch]);

  return (
    <div className="flex flex-col gap-4">
      {/* Search — full width, large touch target */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t("words.searchPlaceholder")}
          aria-label={t("words.searchAria")}
          className="h-12 pl-10 text-base"
        />
      </div>

      {/* Category / Scope / Toggles — stacked on mobile, row on larger screens */}
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center">
        <CategorySelect
          categories={categories}
          value={selected}
          onChange={onSelect}
        />

        <div
          role="tablist"
          aria-label={t("words.scopeAria")}
          className="inline-flex w-full shrink-0 items-center rounded-lg border bg-muted/50 sm:w-auto"
        >
          {SCOPE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={scope === option.value}
              onClick={() => onScope(option.value)}
              className={cn(
                "min-h-11 flex-1 rounded-md px-3 text-base font-medium whitespace-nowrap transition sm:flex-none",
                scope === option.value
                  ? "bg-background text-foreground shadow-xs ring-1 ring-foreground/10"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(option.labelKey)}
            </button>
          ))}
        </div>

        <div className="flex min-h-11 items-center gap-3 text-base text-muted-foreground">
          <Switch
            checked={hideTranslation}
            onCheckedChange={onHideTranslation}
            aria-label={t("words.hideTranslation")}
            className="scale-110"
          />
          <button
            type="button"
            onClick={() => onHideTranslation(!hideTranslation)}
            className="cursor-pointer select-none"
          >
            {t("words.hideTranslation")}
          </button>
        </div>

        <div className="flex min-h-11 items-center gap-3 text-base text-muted-foreground">
          <Switch
            checked={hideMastered}
            onCheckedChange={onHideMastered}
            aria-label={t("words.hideMastered")}
            className="scale-110"
          />
          <button
            type="button"
            onClick={() => onHideMastered(!hideMastered)}
            className="cursor-pointer select-none"
          >
            {t("words.hideMastered")}
          </button>
        </div>
      </div>
    </div>
  );
}
