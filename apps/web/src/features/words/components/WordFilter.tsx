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
    <div className="flex flex-col gap-2">
      {/* Search — full width */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t("words.searchPlaceholder")}
          aria-label={t("words.searchAria")}
          className="pl-8"
        />
      </div>

      {/* Category / Scope / Hide translation — compact row */}
      <div className="flex flex-wrap items-center gap-2">
        <CategorySelect
          categories={categories}
          value={selected}
          onChange={onSelect}
        />

        <div
          role="tablist"
          aria-label={t("words.scopeAria")}
          className="inline-flex shrink-0 items-center rounded-lg border bg-muted/50 p-0.5"
        >
          {SCOPE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={scope === option.value}
              onClick={() => onScope(option.value)}
              className={cn(
                "rounded-md px-2.5 py-1 text-sm font-medium whitespace-nowrap transition",
                scope === option.value
                  ? "bg-background text-foreground shadow-xs ring-1 ring-foreground/10"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(option.labelKey)}
            </button>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground">
          <Switch
            checked={hideTranslation}
            onCheckedChange={onHideTranslation}
            aria-label={t("words.hideTranslation")}
          />
          <button
            type="button"
            onClick={() => onHideTranslation(!hideTranslation)}
            className="cursor-pointer select-none"
          >
            {t("words.hideTranslation")}
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground">
          <Switch
            checked={hideMastered}
            onCheckedChange={onHideMastered}
            aria-label={t("words.hideMastered")}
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
