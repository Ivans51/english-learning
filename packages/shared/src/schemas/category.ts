// TEMPORARY COMPILE SHIM: untouched frontend imports this legacy schema until the clean-slate UI phase replaces it. Backend must not import it.
import { z } from "zod";

/** Filter bucket for words (e.g. `phrasal-verbs`). The slug drives URLs. */
export const categorySchema = z.object({
  id: z.string().uuid(),
  slug: z.string().min(1).max(80),
  name: z.string().min(1).max(120),
  description: z.string().nullable(),
  icon: z.string().nullable(),
  sortOrder: z.number().int(),
  wordCount: z.number().int().optional(),
});

/** GET /api/categories */
export const categoriesResponseSchema = z.array(categorySchema);

export type Category = z.infer<typeof categorySchema>;
export type CategoriesResponse = z.infer<typeof categoriesResponseSchema>;
