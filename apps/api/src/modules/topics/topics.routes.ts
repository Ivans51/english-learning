import { generateTopicSchema } from "@english-learning/shared";
import { Hono } from "hono";
import { z } from "zod";
import { env } from "../../config/env";
import { jsonValidator } from "../../lib/validate";
import { type AuthEnv, withUser } from "../../middlewares/auth.middleware";
import { rateLimit } from "../../middlewares/rate-limit";
import {
  createTopicWithAi,
  deleteTopic,
  getTopicBySlug,
  listTopics,
} from "./topics.service";

export const routes = new Hono<AuthEnv>();

const slugSchema = z.string().min(1).max(80);

/** Titles only — no Mistral call on the list. */
routes.get("/topics", withUser, async (c) => {
  c.header("Cache-Control", "no-store");
  return c.json(await listTopics(c.var.user));
});

/**
 * POST /api/topics/generate — the student types the title; Mistral drafts the
 * summary + level and the topic is saved as their own. The explanation itself
 * is still generated lazily on the first open.
 */
routes.post(
  "/topics/generate",
  rateLimit({
    windowMs: env.AI_RATE_LIMIT_WINDOW_MS,
    max: env.AI_RATE_LIMIT_MAX,
  }),
  jsonValidator(generateTopicSchema),
  withUser,
  async (c) =>
    c.json(await createTopicWithAi(c.var.user, c.req.valid("json")), 201),
);

/**
 * DELETE /api/topics/:slug — removes a topic the student created themselves.
 * Official and other students' topics answer 404. Free: no Mistral call.
 */
routes.delete("/topics/:slug", withUser, async (c) => {
  const slug = c.req.param("slug");
  if (!slugSchema.safeParse(slug).success) {
    return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
  }
  return c.json(await deleteTopic(c.var.user, slug));
});

/**
 * GET /api/topics/:slug — generates and persists the explanation the first
 * time it is requested, then serves it from Neon.
 */
routes.get(
  "/topics/:slug",
  rateLimit({
    windowMs: env.AI_RATE_LIMIT_WINDOW_MS,
    max: env.AI_RATE_LIMIT_MAX,
  }),
  withUser,
  async (c) => {
    const slug = c.req.param("slug");
    if (!slugSchema.safeParse(slug).success) {
      return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
    }
    c.header("Cache-Control", "no-store");
    return c.json(await getTopicBySlug(c.var.user, slug));
  },
);
