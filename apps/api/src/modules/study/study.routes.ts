import {
  completeStudySchema,
  evaluateExerciseSchema,
  explanationLanguageSchema,
  levelSchema,
  setStudyStatusSchema,
  studyDifficultySchema,
  studyRandomQuerySchema,
  translationDirectionSchema,
} from "@english-learning/shared";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { z } from "zod";
import { env } from "../../config/env";
import { jsonValidator, queryValidator } from "../../lib/validate";
import { type AuthEnv, withUser } from "../../middlewares/auth.middleware";
import { rateLimit } from "../../middlewares/rate-limit";
import {
  completeStudy,
  evaluateExercise,
  evaluateSpeech,
  getStudyPack,
  listRandomStudyWords,
  setStudyStatus,
} from "./study.service";

export const routes = new Hono<AuthEnv>();

const wordIdSchema = z.string().uuid();
const aiLimit = () =>
  rateLimit({
    windowMs: env.AI_RATE_LIMIT_WINDOW_MS,
    max: env.AI_RATE_LIMIT_MAX,
  });

const notFound = (c: { json: (v: unknown, s: number) => Response }) =>
  c.json({ error: "Not found", code: "NOT_FOUND" }, 404);

/** Reject malformed ids before auth/DB work (mirrors words.routes checks). */
const requireWordId = createMiddleware<AuthEnv>(async (c, next) => {
  if (!wordIdSchema.safeParse(c.req.param("wordId")).success) {
    return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
  }
  await next();
});

/** GET /api/study/random?category=all&level=all&excludeIds=a,b&limit=10 */
routes.get(
  "/study/random",
  queryValidator(studyRandomQuerySchema),
  withUser,
  async (c) => {
    const words = await listRandomStudyWords(c.var.user, c.req.valid("query"));
    return c.json({ words });
  },
);

/** POST /api/study/:wordId/pack?direction=en-es&difficulty=hard&refresh=1 — one Mistral call, no DB write. */
routes.post(
  "/study/:wordId/pack",
  aiLimit(),
  requireWordId,
  withUser,
  async (c) => {
    const id = c.req.param("wordId");
    if (!wordIdSchema.safeParse(id).success) return notFound(c);
    const parsed = translationDirectionSchema.safeParse(
      c.req.query("direction"),
    );
    const refresh = c.req.query("refresh");
    const level = levelSchema.safeParse(c.req.query("level"));
    const difficulty = studyDifficultySchema.safeParse(
      c.req.query("difficulty"),
    );
    return c.json(
      await getStudyPack(
        c.var.user,
        id,
        parsed.success ? parsed.data : undefined,
        {
          fresh: refresh === "1" || refresh === "true",
          level: level.success ? level.data : undefined,
          difficulty: difficulty.success ? difficulty.data : undefined,
        },
      ),
    );
  },
);

/** POST /api/study/:wordId/evaluate — Tabs 1–3 (Mistral). */
routes.post(
  "/study/:wordId/evaluate",
  aiLimit(),
  jsonValidator(evaluateExerciseSchema),
  requireWordId,
  withUser,
  async (c) => {
    const id = c.req.param("wordId");
    if (!wordIdSchema.safeParse(id).success) return notFound(c);
    return c.json(await evaluateExercise(c.var.user, id, c.req.valid("json")));
  },
);

/**
 * POST /api/study/:wordId/evaluate-speech — Tab 4.
 * Multipart: `audio` (File) + `expectedSentence` (string).
 */
routes.post(
  "/study/:wordId/evaluate-speech",
  aiLimit(),
  requireWordId,
  withUser,
  async (c) => {
    const id = c.req.param("wordId");
    const body = await c.req.parseBody();
    const audio = body.audio;
    const expectedSentence = body.expectedSentence ?? body.expectedText;
    if (!(audio instanceof File) || typeof expectedSentence !== "string") {
      return c.json(
        {
          error: "Missing audio or expectedSentence",
          code: "VALIDATION_ERROR",
        },
        400,
      );
    }
    if (audio.size > 2 * 1024 * 1024) {
      return c.json(
        { error: "Audio is too large", code: "AUDIO_TOO_LARGE" },
        400,
      );
    }
    const language = explanationLanguageSchema.safeParse(body.language);
    const level = levelSchema.safeParse(body.level);
    const difficulty = studyDifficultySchema.safeParse(body.difficulty);
    return c.json(
      await evaluateSpeech(
        c.var.user,
        id,
        audio,
        expectedSentence,
        language.success ? language.data : undefined,
        level.success ? level.data : undefined,
        difficulty.success ? difficulty.data : undefined,
      ),
    );
  },
);

/** POST /api/study/:wordId/status — manual mastered ⇄ new toggle. */
routes.post(
  "/study/:wordId/status",
  jsonValidator(setStudyStatusSchema),
  requireWordId,
  withUser,
  async (c) => {
    const id = c.req.param("wordId");
    if (!wordIdSchema.safeParse(id).success) return notFound(c);
    return c.json(await setStudyStatus(c.var.user, id, c.req.valid("json")));
  },
);

/** POST /api/study/:wordId/complete — average >= 60 enforced server-side. */
routes.post(
  "/study/:wordId/complete",
  jsonValidator(completeStudySchema),
  requireWordId,
  withUser,
  async (c) => {
    const id = c.req.param("wordId");
    if (!wordIdSchema.safeParse(id).success) return notFound(c);
    return c.json(await completeStudy(c.var.user, id, c.req.valid("json")));
  },
);
