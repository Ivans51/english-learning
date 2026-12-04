import type { Category } from "@english-learning/shared";

/**
 * The catalog ships with English category names in the DB. The UI is in Spanish,
 * so map the known slugs to Spanish labels and fall back to the stored name for
 * anything new (e.g. a category the AI suggested).
 */
const SPANISH_LABELS: Record<string, string> = {
  numbers: "Números",
  "essential-verbs": "Verbos esenciales",
  "phrasal-verbs": "Phrasal verbs",
  animals: "Animales",
  "fruits-vegetables": "Frutas y verduras",
  "daily-expressions": "Expresiones diarias",
};

export function categoryLabel(
  category: Pick<Category, "slug" | "name">,
): string {
  return SPANISH_LABELS[category.slug] ?? category.name;
}
