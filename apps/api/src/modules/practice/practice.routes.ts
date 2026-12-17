import type { Level } from "@english-learning/shared";
import {
  checkMeaningRequestSchema,
  checkWritingRequestSchema,
  levelSchema,
  ttsRequestSchema,
} from "@english-learning/shared";
import { Hono } from "hono";
import { env } from "../../config/env";
import { generateSpeech, transcribeAudio } from "../../lib/cloudflare";
import { jsonValidator } from "../../lib/validate";
import { type AuthEnv, withUser } from "../../middlewares/auth.middleware";
import { rateLimit } from "../../middlewares/rate-limit";
import { validateMeaning } from "../ai/ai.service";
import { compareSentences } from "./practice.service";

export const routes = new Hono<AuthEnv>();

/**
 * POST /api/practice/tts — text → audio (Cloudflare Deepgram Aura 2).
 * Returns raw audio bytes, not JSON.
 */
routes.post(
  "/practice/tts",
  rateLimit({
    windowMs: env.AI_RATE_LIMIT_WINDOW_MS,
    max: env.AI_RATE_LIMIT_MAX,
  }),
  jsonValidator(ttsRequestSchema),
  async (c) => {
    const { text } = c.req.valid("json");
    const { audioBuffer, contentType } = await generateSpeech(text);
    return new Response(audioBuffer, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-store",
      },
    });
  },
);

/**
 * POST /api/practice/check-writing — score a typed attempt (free, no AI).
 */
routes.post(
  "/practice/check-writing",
  jsonValidator(checkWritingRequestSchema),
  (c) => {
    const { expectedText, actualText } = c.req.valid("json");
    return c.json({
      expectedText,
      actualText,
      ...compareSentences(expectedText, actualText),
    });
  },
);

/**
 * POST /api/practice/check-meaning — AI-graded "what does this word mean?".
 */
routes.post(
  "/practice/check-meaning",
  rateLimit({
    windowMs: env.AI_RATE_LIMIT_WINDOW_MS,
    max: env.AI_RATE_LIMIT_MAX,
  }),
  withUser,
  jsonValidator(checkMeaningRequestSchema),
  async (c) => {
    const { term, expected, actual } = c.req.valid("json");
    const level = levelSchema.safeParse(c.var.user.englishLevel).success
      ? (c.var.user.englishLevel as Level)
      : "A1";
    return c.json(
      await validateMeaning({
        userId: c.var.user.id,
        level,
        term,
        expected,
        actual,
      }),
    );
  },
);

/**
 * POST /api/practice/check-speech — score a spoken attempt (Cloudflare Whisper).
 * Multipart form: `audio` (File) + `expectedText` (string).
 */
routes.post(
  "/practice/check-speech",
  rateLimit({
    windowMs: env.AI_RATE_LIMIT_WINDOW_MS,
    max: env.AI_RATE_LIMIT_MAX,
  }),
  async (c) => {
    const body = await c.req.parseBody();
    const audio = body.audio;
    const expectedText = body.expectedText;

    if (!(audio instanceof File) || typeof expectedText !== "string") {
      return c.json(
        { error: "Missing audio or expectedText", code: "VALIDATION_ERROR" },
        400,
      );
    }
    // Speech and writing score the same kind of practice sentence.
    if (
      !checkWritingRequestSchema.shape.expectedText.safeParse(expectedText)
        .success
    ) {
      return c.json(
        { error: "Invalid expectedText", code: "VALIDATION_ERROR" },
        400,
      );
    }
    // Guard against oversized clips before base64-encoding them.
    if (audio.size > 2 * 1024 * 1024) {
      return c.json(
        { error: "Audio is too large", code: "AUDIO_TOO_LARGE" },
        400,
      );
    }

    const transcript = await transcribeAudio(audio);
    return c.json({
      expectedText,
      transcript,
      ...compareSentences(expectedText, transcript),
    });
  },
);
