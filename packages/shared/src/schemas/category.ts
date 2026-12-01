import { z } from "zod";

/** Filter bucket for words (e.g. `phrasal-verbs`). The slug drives URLs. */
export const categorySchema = z.object({
  id: z.string().uuid(),
  slug: z.string().min(1).max(80),
  name: z.string().min(1).max(120),
  description: z.string().nullable(),
});

export type Category = z.infer<typeof categorySchema>;
