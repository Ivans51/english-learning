import { Hono } from "hono";
import { z } from "zod";
import { env } from "../../config/env";
import { type AuthEnv, withUser } from "../../middlewares/auth.middleware";
import { rateLimit } from "../../middlewares/rate-limit";
import { getTopicBySlug, listTopics } from "./topics.service";

export const routes = new Hono<AuthEnv>();

const slugSchema = z.string().min(1).max(80);

/** Titles only — no Mistral call on the list. */
routes.get("/topics", withUser, async (c) => c.json(await listTopics()));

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
    return c.json(await getTopicBySlug(c.var.user, slug));
  },
);
