import {
  completeWordRequestSchema,
  createWordSchema,
  updateWordSchema,
  wordsQuerySchema,
  wordsResponseSchema,
} from "@english-learning/shared";
import { Hono } from "hono";
import { z } from "zod";
import { toLevel } from "../../lib/level";
import { jsonValidator, queryValidator } from "../../lib/validate";
import { type AuthEnv, withUser } from "../../middlewares/auth.middleware";
import { aiRateLimit } from "../../middlewares/rate-limit";
import { completeWord } from "../ai/ai.service";
import {
  deleteWord,
  explainWord,
  listWords,
  registerWord,
  updateWord,
} from "./words.service";

export const routes = new Hono<AuthEnv>();

const wordIdSchema = z.string().uuid();

/** GET /api/words?category=phrasal-verbs&q=give — global + own words. */
routes.get("/words", queryValidator(wordsQuerySchema), withUser, async (c) => {
  const result = await listWords(c.var.user, c.req.valid("query"));
  c.header("Cache-Control", "no-store");
  // Validate response shape
  return c.json(wordsResponseSchema.parse(result));
});

/** POST /api/words — register a word for the signed-in student. */
routes.post("/words", jsonValidator(createWordSchema), withUser, async (c) => {
  const word = await registerWord(c.var.user, c.req.valid("json"));
  return c.json(word, 201);
});

/**
 * DELETE /api/words/:id — removes a word the student registered themselves.
 * Official and other students' words answer 404. Free: no Mistral call.
 */
routes.delete("/words/:id", withUser, async (c) => {
  const id = c.req.param("id");
  if (!wordIdSchema.safeParse(id).success) {
    return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
  }
  return c.json(await deleteWord(c.var.user, id));
});

/**
 * PATCH /api/words/:id — edits a word the student registered themselves.
 * Official and other students' words answer 404. Free: no Mistral call.
 */
routes.patch(
  "/words/:id",
  jsonValidator(updateWordSchema),
  withUser,
  async (c) => {
    const id = c.req.param("id");
    if (!wordIdSchema.safeParse(id).success) {
      return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
    }
    return c.json(await updateWord(c.var.user, id, c.req.valid("json")));
  },
);

/**
 * POST /api/words/complete — AI fills translation + phonetic for a term
 * (used by the "Register a word" dialog).
 */
routes.post(
  "/words/complete",
  aiRateLimit(),
  jsonValidator(completeWordRequestSchema),
  withUser,
  async (c) => {
    const { term, categories } = c.req.valid("json");
    const level = toLevel(c.var.user.englishLevel);
    return c.json(
      await completeWord({ userId: c.var.user.id, level, term, categories }),
    );
  },
);

/** POST /api/words/:id/explain — cached in Neon, generated only on a miss. */
routes.post("/words/:id/explain", aiRateLimit(), withUser, async (c) => {
  const id = c.req.param("id");
  if (!wordIdSchema.safeParse(id).success) {
    return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
  }
  c.header("Cache-Control", "no-store");
  return c.json(await explainWord(c.var.user, id));
});
