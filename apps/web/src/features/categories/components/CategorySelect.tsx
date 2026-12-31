import type { Category } from "@english-learning/shared";
import { Check, ChevronDown, Search, Tag } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { categoryLabel } from "../categoryLabels";

/**
 * Category filter as a searchable select (combobox): a trigger button that
 * opens a popover with a search field and a filtered option list. Kept as a
 * minimal bridge for the untouched Study settings sheet.
 */
export function CategorySelect({
  categories,
  value,
  onChange,
}: {
  categories: Category[];
  value: string;
  onChange: (slug: string) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const options = useMemo(
    () => [
      { slug: "", name: t("categories.select.all") },
      ...categories.map((c) => ({ slug: c.slug, name: categoryLabel(c) })),
    ],
    [categories, t],
  );

  const filtered = options.filter((o) =>
    o.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const current = options.find((o) => o.slug === value) ?? options[0];

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="h-12 w-full shrink-0 justify-start gap-2 text-base font-normal"
          aria-label={t("categories.select.aria")}
        >
          <Tag className="text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate text-left">
            {current.name}
          </span>
          <ChevronDown className="shrink-0 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[calc(100vw-2rem)] p-1 sm:w-64"
      >
        <div className="p-1">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("categories.select.searchPlaceholder")}
              aria-label={t("categories.select.searchAria")}
              className="h-11 pl-10 text-base"
            />
          </div>
        </div>
        <div className="max-h-72 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-base text-muted-foreground">
              {t("categories.select.empty")}
            </p>
          ) : (
            filtered.map((option) => {
              const isSelected = option.slug === value;
              return (
                <button
                  key={option.slug || "all"}
                  type="button"
                  onClick={() => {
                    onChange(option.slug);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-base transition",
                    isSelected
                      ? "bg-accent text-accent-foreground"
                      : "hover:bg-muted",
                  )}
                >
                  <span className="truncate">{option.name}</span>
                  {isSelected && <Check className="size-5 shrink-0" />}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
