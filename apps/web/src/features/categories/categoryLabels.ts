import type { Category } from "@english-learning/shared";
import i18n from "@/i18n";

/**
 * The catalog ships with English category names in the DB. Map the known slugs
 * to localized labels and fall back to the stored name for anything new (e.g. a
 * category the AI suggested).
 *
 * Reads from the i18n singleton so it stays in sync with the active language;
 * components that call this also subscribe to language changes via
 * `useTranslation`, so they re-render with the new label.
 */
export function categoryLabel(
  category: Pick<Category, "slug" | "name">,
): string {
  return i18n.t(`categories.${category.slug}`, {
    defaultValue: category.name,
  });
}
