import type { Level } from "@english-learning/shared";
import {
  completeWordRequestSchema,
  createWordSchema,
  levelSchema,
  practiceChatRequestSchema,
  progressCheckSchema,
  progressSetSchema,
  updateWordSchema,
  wordsQuerySchema,
  wordsResponseSchema,
} from "@english-learning/shared";
import { Hono } from "hono";
import { z } from "zod";
import { env } from "../../config/env";
import { jsonValidator, queryValidator } from "../../lib/validate";
import { type AuthEnv, withUser } from "../../middlewares/auth.middleware";
import { rateLimit } from "../../middlewares/rate-limit";
import { completeWord } from "../ai/ai.service";
import {
  deleteWord,
  explainWord,
  listWords,
  practiceSentenceForWord,
  practiceWordChat,
  recordCheck,
  registerWord,
  setProgress,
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
  rateLimit({
    windowMs: env.AI_RATE_LIMIT_WINDOW_MS,
    max: env.AI_RATE_LIMIT_MAX,
  }),
  jsonValidator(completeWordRequestSchema),
  withUser,
  async (c) => {
    const { term, categories } = c.req.valid("json");
    const level = levelSchema.safeParse(c.var.user.englishLevel).success
      ? (c.var.user.englishLevel as Level)
      : "A1";
    return c.json(
      await completeWord({ userId: c.var.user.id, level, term, categories }),
    );
  },
);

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
    c.header("Cache-Control", "no-store");
    return c.json(await explainWord(c.var.user, id));
  },
);

/**
 * POST /api/words/:id/check — record a locally-graded challenge result
 * (Phase A). Free: no Mistral call, so no AI rate limit.
 */
routes.post(
  "/words/:id/check",
  jsonValidator(progressCheckSchema),
  withUser,
  async (c) => {
    const id = c.req.param("id");
    if (!wordIdSchema.safeParse(id).success) {
      return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
    }
    return c.json(await recordCheck(c.var.user, id, c.req.valid("json")));
  },
);

/**
 * POST /api/words/:id/progress — replace the persisted check set.
 * Used when a study session completes, so the card reflects the latest attempt.
 */
routes.post(
  "/words/:id/progress",
  jsonValidator(progressSetSchema),
  withUser,
  async (c) => {
    const id = c.req.param("id");
    if (!wordIdSchema.safeParse(id).success) {
      return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
    }
    return c.json(await setProgress(c.var.user, id, c.req.valid("json")));
  },
);

/**
 * POST /api/words/:id/practice-sentence — a random example sentence that uses
 * the word (Mistral). Seeds the study panel's writing exercise.
 */
routes.post(
  "/words/:id/practice-sentence",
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
    return c.json(await practiceSentenceForWord(c.var.user, id));
  },
);

/**
 * POST /api/words/:id/practice-chat — Phase B. Mistral validates a sentence or
 * answers a doubt; a pass credits the "context" check. Guarded by the AI rate
 * limit and a separate daily chat quota.
 */
routes.post(
  "/words/:id/practice-chat",
  rateLimit({
    windowMs: env.AI_RATE_LIMIT_WINDOW_MS,
    max: env.AI_RATE_LIMIT_MAX,
  }),
  jsonValidator(practiceChatRequestSchema),
  withUser,
  async (c) => {
    const id = c.req.param("id");
    if (!wordIdSchema.safeParse(id).success) {
      return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
    }
    return c.json(await practiceWordChat(c.var.user, id, c.req.valid("json")));
  },
);
