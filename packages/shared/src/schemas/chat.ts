import { z } from "zod";

/**
 * Free-form tutor chat contracts.
 *
 * Unlike the JSON-mode study endpoints, the chat reply is streamed as plain
 * text (so tokens can appear live). The model is asked to open its reply with a
 * single mode tag — EXPLICACIÓN / MEJORA / SUGERENCIA — which the API parses and
 * re-emits as a `mode` event before the text deltas. These shapes are shared so
 * the API validates the request and the web renders the same types.
 */

/** What the tutor decided to do with the student's message. */
export const chatModeSchema = z.enum([
  "explanation",
  "improvement",
  "suggestion",
]);

export type ChatMode = z.infer<typeof chatModeSchema>;

/** One turn in the conversation (mirrors the study chat message). */
export const chatTurnSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(4000),
});

export type ChatTurn = z.infer<typeof chatTurnSchema>;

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
 * line. A stream is always `mode` (once) → `delta`* → `done`, or a single
 * `error` if the model call failed mid-stream.
 */
export type ChatStreamEvent =
  | { type: "mode"; mode: ChatMode }
  | { type: "delta"; text: string }
  | { type: "done" }
  | { type: "error"; code: string };
