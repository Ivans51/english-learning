import type { Category } from "@english-learning/shared";
import i18n from "@/i18n";

/**
 * Maps the catalog's known category slugs to localized labels and falls back
 * to the stored name for anything new. Reads from the i18n singleton so it
 * stays in sync with the active language; callers also subscribe to language
 * changes via `useTranslation`, so they re-render with the new label.
 */
export function categoryLabel(
  category: Pick<Category, "slug" | "name">,
): string {
  return i18n.t(`categories.${category.slug}`, {
    defaultValue: category.name,
  });
}
