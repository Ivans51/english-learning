import { z } from "zod";

/**
 * Study / "Validar conocimiento" contracts (PER-107).
 *
 * A student proves a word is mastered by passing up to five check types. The
 * four non-speaking checks are graded locally (free); "context" is validated by
 * the Mistral practice chat. These shapes are shared so the API validates the
 * request/response and the web renders the same types.
 */

export const checkTypeSchema = z.enum([
  "meaning",
  "listening",
  "writing",
  "context",
  "speaking",
]);

export type CheckType = z.infer<typeof checkTypeSchema>;

/** Set the persisted check set for one word — used when a study session completes. */
export const progressSetSchema = z.object({
  checks: z.array(checkTypeSchema),
});

export type ProgressSetInput = z.infer<typeof progressSetSchema>;

/** POST /api/words/:id/check — a locally-graded challenge result. */
export const progressCheckSchema = z.object({
  check: checkTypeSchema,
  passed: z.boolean(),
});

export type ProgressCheckInput = z.infer<typeof progressCheckSchema>;

/** One chat turn in the practice conversation. */
export const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(2000),
});

export type ChatMessage = z.infer<typeof chatMessageSchema>;

/** POST /api/words/:id/practice-chat — the server trims to the last N turns. */
export const practiceChatRequestSchema = z.object({
  messages: z.array(chatMessageSchema).min(1).max(50),
});

export type PracticeChatRequest = z.infer<typeof practiceChatRequestSchema>;

/** What Mistral must return each turn (JSON mode + Zod validated). */
export const practiceChatResponseSchema = z.object({
  reply: z.string(),
  passedValidation: z.boolean(),
});

export type PracticeChatResponse = z.infer<typeof practiceChatResponseSchema>;
