import type { Level } from "@english-learning/shared";
import {
  levelSchema,
  translateRequestSchema,
  translateResponseSchema,
} from "@english-learning/shared";
import { Hono } from "hono";
import { env } from "../../config/env";
import { getDb } from "../../db";
import { categories } from "../../db/schema";
import { jsonValidator } from "../../lib/validate";
import { type AuthEnv, withUser } from "../../middlewares/auth.middleware";
import { rateLimit } from "../../middlewares/rate-limit";
import { translateText } from "../ai/ai.service";

export const routes = new Hono<AuthEnv>();

/** POST /api/translate — AI translation (en/es), see `translateText`. */
routes.post(
  "/translate",
  rateLimit({
    windowMs: env.AI_RATE_LIMIT_WINDOW_MS,
    max: env.AI_RATE_LIMIT_MAX,
  }),
  jsonValidator(translateRequestSchema),
  withUser,
  async (c) => {
    const request = c.req.valid("json");
    const level = levelSchema.safeParse(c.var.user.englishLevel).success
      ? (c.var.user.englishLevel as Level)
      : "A1";

    // Existing category names only: the AI picks from this list (or null).
    let categoryNames: string[] = [];
    try {
      const rows = await getDb()
        .select({ name: categories.name })
        .from(categories);
      categoryNames = rows.map((r) => r.name);
    } catch {
      categoryNames = [];
    }

    const result = await translateText({
      userId: c.var.user.id,
      level,
      request,
      categories: categoryNames,
    });
    return c.json(translateResponseSchema.parse(result));
  },
);
