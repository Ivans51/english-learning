// TEMPORARY COMPILE SHIM: untouched frontend imports this legacy schema until the clean-slate UI phase replaces it. Backend must not import it.
import { z } from "zod";

/**
 * Free-form tutor chat contracts.
 *
 * The tutor answers with one JSON object: a conversational `reply` and, only
 * when the student made a mistake worth pointing out, a secondary
 * `correction`. The server turns that object into the events the web renders,
 * so the reply keeps the conversation going and the correction never replaces
 * it (the old mode-tag protocol did exactly that: a bare "MEJORA" line and no
 * follow-up question).
 */

/** One turn in the conversation (mirrors the study chat message). */
export const chatTurnSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(4000),
});

export type ChatTurn = z.infer<typeof chatTurnSchema>;

/**
 * What the tutor fixed in the student's message: the exact fragment they wrote,
 * the natural version and a one-line tip. The web draws `wrong` struck through
 * in red, `better` in green and `tip` underneath.
 */
export const chatCorrectionSchema = z.object({
  wrong: z.string().trim().min(1).max(300),
  better: z.string().trim().min(1).max(300),
  tip: z.string().trim().max(400).optional(),
});

export type ChatCorrection = z.infer<typeof chatCorrectionSchema>;

/**
 * The tutor's JSON answer. `correction` is nullable (most turns have none) and
 * forgiving: a malformed correction degrades to `null` instead of sinking a
 * perfectly good reply.
 */
export const chatReplySchema = z.object({
  reply: z.string().trim().min(1).max(1200),
  correction: chatCorrectionSchema.nullable().catch(null).default(null),
});

export type ChatReply = z.infer<typeof chatReplySchema>;

/**
 * POST /api/chat — the topic is optional (free chat without one) and the server
 * sends only the last `AI_CHAT_HISTORY` turns to the model.
 */
export const chatRequestSchema = z.object({
  topic: z.string().trim().min(1).max(200).optional(),
  messages: z.array(chatTurnSchema).min(1).max(50),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;

/** POST /api/chat/random-topic — topics the student already saw, so the server avoids repeating them. */
export const randomTopicRequestSchema = z.object({
  exclude: z.array(z.string().trim().min(1).max(200)).max(10).optional(),
});

export type RandomTopicRequest = z.infer<typeof randomTopicRequestSchema>;

/**
 * What the model returns for a random-topic request: several candidates in one
 * call, so the server can pick a fresh one instead of relying on sampling
 * alone (small levels make the model repeat itself). Items are kept loose here
 * and cleaned in the service: one slightly off candidate must not sink the
 * whole request.
 */
export const randomTopicBatchSchema = z.object({
  topics: z.array(z.string()).min(1).max(10),
});

export type RandomTopicBatch = z.infer<typeof randomTopicBatchSchema>;

/** POST /api/chat/random-topic — an AI-picked conversation starter. */
export const randomTopicResponseSchema = z.object({
  topic: z.string(),
});

export type RandomTopicResponse = z.infer<typeof randomTopicResponseSchema>;

/**
 * Server-Sent Events emitted by `POST /api/chat`, one JSON object per `data:`
 * line. A stream is always `delta` (the whole reply) → `correction` → `done`,
 * or a single `error` if the model call failed.
 */
export type ChatStreamEvent =
  | { type: "delta"; text: string }
  | { type: "correction"; correction: ChatCorrection | null }
  | { type: "done" }
  | { type: "error"; code: string };
