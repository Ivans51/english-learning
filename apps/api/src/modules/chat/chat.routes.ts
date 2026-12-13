import type { Level } from "@english-learning/shared";
import {
  chatRequestSchema,
  levelSchema,
  randomTopicRequestSchema,
} from "@english-learning/shared";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { env } from "../../config/env";
import { HttpError } from "../../lib/errors";
import { jsonValidator } from "../../lib/validate";
import { type AuthEnv, withUser } from "../../middlewares/auth.middleware";
import { rateLimit } from "../../middlewares/rate-limit";
import { generateRandomTopic, streamChat } from "../ai/ai.service";

export const routes = new Hono<AuthEnv>();

/** Coerce the stored level string to a Level, defaulting to A1. */
function levelOf(value: string): Level {
  return levelSchema.safeParse(value).success ? (value as Level) : "A1";
}

const aiRateLimit = rateLimit({
  windowMs: env.AI_RATE_LIMIT_WINDOW_MS,
  max: env.AI_RATE_LIMIT_MAX,
});

/**
 * POST /api/chat — streams the tutor reply as Server-Sent Events.
 * Each `data:` line is a JSON `ChatStreamEvent`: `mode` → `delta`* → `done`,
 * or a single `error` if the model call failed mid-stream.
 */
routes.post(
  "/chat",
  aiRateLimit,
  jsonValidator(chatRequestSchema),
  withUser,
  async (c) => {
    const { topic, messages } = c.req.valid("json");
    const user = c.var.user;

    return streamSSE(c, async (stream) => {
      try {
        for await (const event of streamChat({
          userId: user.id,
          level: levelOf(user.englishLevel),
          topic,
          history: messages,
        })) {
          await stream.writeSSE({ data: JSON.stringify(event) });
        }
      } catch (err) {
        const code = err instanceof HttpError ? err.code : "AI_FAILED";
        await stream.writeSSE({
          data: JSON.stringify({ type: "error", code }),
        });
      }
    });
  },
);

/** POST /api/chat/random-topic — an AI-picked conversation starter. */
routes.post(
  "/chat/random-topic",
  aiRateLimit,
  jsonValidator(randomTopicRequestSchema),
  withUser,
  async (c) => {
    const { exclude } = c.req.valid("json");

    return c.json(
      await generateRandomTopic({
        userId: c.var.user.id,
        level: levelOf(c.var.user.englishLevel),
        exclude,
      }),
    );
  },
);
