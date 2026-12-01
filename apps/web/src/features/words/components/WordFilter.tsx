import type { Category } from "@english-learning/shared";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";

/**
 * Category chips + debounced search. The debounce lives here so callers can
 * hand over a plain `useState` setter (stable identity) without worrying about
 * effect loops.
 */
export function WordFilter({
  categories,
  selected,
  onSelect,
  search,
  onSearch,
}: {
  categories: Category[];
  selected: string;
  onSelect: (slug: string) => void;
  search: string;
  onSearch: (value: string) => void;
}) {
  const [draft, setDraft] = useState(search);

  useEffect(() => {
    const timer = setTimeout(() => onSearch(draft), 300);
    return () => clearTimeout(timer);
  }, [draft, onSearch]);

  const chips: Array<{ slug: string; name: string; icon?: string | null }> = [
    { slug: "", name: "All" },
    ...categories,
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {chips.map((chip) => {
          const isSelected = chip.slug === selected;
          return (
            <button
              key={chip.slug || "all"}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(chip.slug)}
              className={`rounded-full border px-3 py-1 text-sm transition ${
                isSelected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:bg-muted"
              }`}
            >
              {chip.icon ? `${chip.icon} ` : ""}
              {chip.name}
            </button>
          );
        })}
      </div>

      <Input
        type="search"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="Search words or translations…"
        aria-label="Search words"
      />
    </div>
  );
}
