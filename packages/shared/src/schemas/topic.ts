import { z } from "zod";
import { levelSchema } from "./lesson";
import { topicContentSchema } from "./ai";

/**
 * A grammar topic ("Has vs Have").
 *
 * `contentAi` is `null` until it has been generated once — the API fills it in
 * on the first request and every later request is served from Neon.
 * `createdByUserId` is `null` for official topics.
 */
export const topicSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  level: levelSchema,
  summary: z.string().nullable(),
  contentAi: topicContentSchema.nullable(),
  createdByUserId: z.string().uuid().nullable(),
});

export type Topic = z.infer<typeof topicSchema>;
