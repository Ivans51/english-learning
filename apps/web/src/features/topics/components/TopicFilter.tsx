import { Search, SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export type Scope = "all" | "official" | "mine";

const SCOPE_OPTIONS: Array<{ value: Scope; labelKey: string }> = [
  { value: "all", labelKey: "topics.scope.all" },
  { value: "official", labelKey: "topics.scope.official" },
  { value: "mine", labelKey: "topics.scope.mine" },
];

/**
 * Topic filter bar: one search field plus a filter button that opens a bottom
 * sheet holding the ownership scope (All / Official / Mine). It mirrors
 * WordFilter so both lists feel the same.
 *
 * The debounce lives here so callers can hand over a plain `useState` setter
 * (stable identity) without worrying about effect loops.
 */
export function TopicFilter({
  search,
  onSearch,
  scope,
  onScope,
}: {
  search: string;
  onSearch: (value: string) => void;
  scope: Scope;
  onScope: (scope: Scope) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(search);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => onSearch(draft), 300);
    return () => clearTimeout(timer);
  }, [draft, onSearch]);

  // Count non-default filters so the badge explains why the list looks short.
  const activeFilters = (search.trim() ? 1 : 0) + (scope !== "mine" ? 1 : 0);

  const clearFilters = () => {
    setDraft("");
    onSearch("");
    onScope("mine");
  };

  return (
    <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t("topics.searchPlaceholder")}
          aria-label={t("topics.searchAria")}
          className="h-12 bg-background pl-10 text-base"
        />
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="relative size-12 shrink-0"
            aria-label={t("topics.filtersAria", { count: activeFilters })}
            title={t("topics.filters")}
          >
            <SlidersHorizontal className="size-5" />
            {activeFilters > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums">
                {activeFilters}
              </span>
            )}
          </Button>
        </SheetTrigger>

        <SheetContent
          side="bottom"
          className="max-h-[85vh] gap-0 rounded-t-2xl px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:mx-auto sm:max-w-lg"
        >
          <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-muted-foreground/30" />
          <SheetHeader className="px-0 pt-4">
            <SheetTitle className="text-xl">{t("topics.filters")}</SheetTitle>
            <SheetDescription className="text-base">
              {t("topics.filtersDescription")}
            </SheetDescription>
          </SheetHeader>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto py-4">
            <div className="space-y-2">
              <p className="text-sm font-medium text-muted-foreground">
                {t("topics.scopeAria")}
              </p>
              <div
                role="tablist"
                aria-label={t("topics.scopeAria")}
                className="inline-flex w-full items-center rounded-lg border bg-muted/50"
              >
                {SCOPE_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="tab"
                    aria-selected={scope === option.value}
                    onClick={() => onScope(option.value)}
                    className={cn(
                      "min-h-11 flex-1 rounded-md px-3 text-base font-medium whitespace-nowrap transition",
                      scope === option.value
                        ? "bg-background text-foreground shadow-xs ring-1 ring-foreground/10"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t(option.labelKey)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <SheetFooter className="mt-0 flex-row gap-2 px-0 pb-0">
            <Button
              type="button"
              variant="outline"
              className="h-12 flex-1 text-base"
              onClick={clearFilters}
              disabled={activeFilters === 0}
            >
              {t("topics.clearFilters")}
            </Button>
            <Button
              type="button"
              className="h-12 flex-1 text-base"
              onClick={() => setFiltersOpen(false)}
            >
              {t("common.done")}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
