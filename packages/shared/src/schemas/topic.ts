// TEMPORARY COMPILE SHIM: untouched frontend imports this legacy schema until the clean-slate UI phase replaces it. Backend must not import it.
import { z } from "zod";
import { topicContentSchema } from "./ai";
import { levelSchema } from "./level";

/**
 * A grammar topic ("Has vs Have").
 *
 * `contentAi` is `null` until it has been generated once — the API fills it in
 * on the first request and every later request is served from Neon.
 * `createdByUserId` is `null` for official topics.
 * `canDelete` is computed per request: only the student who created a topic
 * may delete it.
 */
export const topicSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  level: levelSchema,
  summary: z.string().nullable(),
  contentAi: topicContentSchema.nullable(),
  createdByUserId: z.string().uuid().nullable(),
  canDelete: z.boolean(),
});

/** GET /api/topics */
export const topicsResponseSchema = z.array(topicSchema);

/** DELETE /api/topics/:slug */
export const deleteTopicResponseSchema = z.object({
  success: z.boolean(),
});

export type Topic = z.infer<typeof topicSchema>;
export type TopicsResponse = z.infer<typeof topicsResponseSchema>;
export type DeleteTopicResponse = z.infer<typeof deleteTopicResponseSchema>;

/** POST /api/topics/generate — the student types the title of the topic. */
export const generateTopicSchema = z.object({
  title: z.string().trim().min(1).max(120),
});

export type GenerateTopicInput = z.infer<typeof generateTopicSchema>;

/**
 * What Mistral must return for a given title: the card summary and the level.
 * The title itself comes from the student, so it is never invented by the model.
 */
export const topicDraftSchema = z.object({
  summary: z.string().trim().min(1).max(400),
  level: levelSchema,
});

export type TopicDraft = z.infer<typeof topicDraftSchema>;
