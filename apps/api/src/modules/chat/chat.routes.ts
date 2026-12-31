import {
  chatRequestSchema,
  randomTopicRequestSchema,
} from "@english-learning/shared";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { HttpError } from "../../lib/errors";
import { toLevel } from "../../lib/level";
import { jsonValidator } from "../../lib/validate";
import { type AuthEnv, withUser } from "../../middlewares/auth.middleware";
import { aiRateLimit } from "../../middlewares/rate-limit";
import { generateRandomTopic, streamChat } from "../ai/ai.service";

export const routes = new Hono<AuthEnv>();

const chatRateLimit = aiRateLimit();

/**
 * POST /api/chat — streams the tutor reply as Server-Sent Events.
 * Each `data:` line is a JSON `ChatStreamEvent`: `delta` → `correction` → `done`,
 * or a single `error` if the model call failed.
 */
routes.post(
  "/chat",
  chatRateLimit,
  jsonValidator(chatRequestSchema),
  withUser,
  async (c) => {
    const { topic, messages } = c.req.valid("json");
    const user = c.var.user;

    return streamSSE(c, async (stream) => {
      try {
        for await (const event of streamChat({
          userId: user.id,
          level: toLevel(user.englishLevel),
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
  chatRateLimit,
  jsonValidator(randomTopicRequestSchema),
  withUser,
  async (c) => {
    const { exclude } = c.req.valid("json");

    return c.json(
      await generateRandomTopic({
        userId: c.var.user.id,
        level: toLevel(c.var.user.englishLevel),
        exclude,
      }),
    );
  },
);
