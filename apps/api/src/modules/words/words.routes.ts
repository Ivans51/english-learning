import { createWordSchema, wordsQuerySchema } from "@english-learning/shared";
import { Hono } from "hono";
import { z } from "zod";
import { env } from "../../config/env";
import { jsonValidator, queryValidator } from "../../lib/validate";
import { type AuthEnv, withUser } from "../../middlewares/auth.middleware";
import { rateLimit } from "../../middlewares/rate-limit";
import { explainWord, listWords, registerWord } from "./words.service";

export const routes = new Hono<AuthEnv>();

const wordIdSchema = z.string().uuid();

/** GET /api/words?category=phrasal-verbs&q=give — global + own words. */
routes.get("/words", queryValidator(wordsQuerySchema), withUser, async (c) => {
  return c.json(await listWords(c.var.user, c.req.valid("query")));
});

/** POST /api/words — register a word for the signed-in student. */
routes.post("/words", jsonValidator(createWordSchema), withUser, async (c) => {
  const word = await registerWord(c.var.user, c.req.valid("json"));
  return c.json(word, 201);
});

/** POST /api/words/:id/explain — cached in Neon, generated only on a miss. */
routes.post(
  "/words/:id/explain",
  rateLimit({
    windowMs: env.AI_RATE_LIMIT_WINDOW_MS,
    max: env.AI_RATE_LIMIT_MAX,
  }),
  withUser,
  async (c) => {
    const id = c.req.param("id");
    if (!wordIdSchema.safeParse(id).success) {
      return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
    }
    return c.json(await explainWord(c.var.user, id));
  },
);
