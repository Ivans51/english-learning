// TEMPORARY COMPILE SHIM: untouched frontend imports this legacy schema until the clean-slate UI phase replaces it. Backend must not import it.
import { z } from "zod";

/**
 * Shapes Mistral must return. They live in `shared` (not in the API) because
 * both sides need them: the API validates the model's JSON with them before it
 * touches Postgres, and the web renders the stored JSON with the same types.
 */

/** One example, shown as an en/es pair with a short usage note. */
export const aiExampleSchema = z.object({
  en: z.string(),
  es: z.string(),
  note: z.string(),
});

/** JSONB `words.ai_explanation`. */
export const wordExplanationSchema = z.object({
  definition: z.string(),
  partOfSpeech: z.string(),
  examples: z.array(aiExampleSchema),
  usageNotes: z.array(z.string()),
  commonMistakes: z.array(z.string()),
});

/** JSONB `topics.content_ai` — the "Has vs Have" card payload. */
export const topicContentSchema = z.object({
  summary: z.string(),
  rules: z.array(z.string()),
  examples: z.array(aiExampleSchema),
  commonMistakes: z.array(z.string()),
});

export type AiExample = z.infer<typeof aiExampleSchema>;
export type WordExplanation = z.infer<typeof wordExplanationSchema>;
export type TopicContent = z.infer<typeof topicContentSchema>;
