import { ttsRequestSchema } from "@english-learning/shared";
import { Hono } from "hono";
import { generateSpeech } from "../../lib/cloudflare";
import { jsonValidator } from "../../lib/validate";
import { type AuthEnv } from "../../middlewares/auth.middleware";
import { aiRateLimit } from "../../middlewares/rate-limit";

export const routes = new Hono<AuthEnv>();

/**
 * POST /api/practice/tts — text → audio (Cloudflare Deepgram Aura 2).
 * Returns raw audio bytes, not JSON.
 */
routes.post(
  "/practice/tts",
  aiRateLimit(),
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
