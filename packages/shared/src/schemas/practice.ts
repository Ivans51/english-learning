import { z } from "zod";

/**
 * Dictation / practice exercise contracts (Cloudflare TTS + STT exercise).
 *
 * The student hears (or is shown) a random sentence and either types it or
 * says it; the API scores the attempt by word overlap.
 */

/** A generated practice sentence, as Mistral returns it. */
export const practiceSentenceSchema = z.object({
  text: z.string(),
  translation: z.string(),
});

export type PracticeSentence = z.infer<typeof practiceSentenceSchema>;

/** POST /api/practice/tts */
export const ttsRequestSchema = z.object({
  text: z.string().trim().min(1).max(200),
});

export type TtsRequest = z.infer<typeof ttsRequestSchema>;

/** POST /api/practice/check-writing */
export const checkWritingRequestSchema = z.object({
  expectedText: z.string().min(1).max(200),
  actualText: z.string().min(1).max(200),
});

export type CheckWritingRequest = z.infer<typeof checkWritingRequestSchema>;

/** The scoring result shared by the writing and speech checks. */
export const checkResultSchema = z.object({
  score: z.number().int().min(0).max(100),
  passed: z.boolean(),
  missedWords: z.array(z.string()),
});

export type CheckResult = z.infer<typeof checkResultSchema>;

export const checkWritingResponseSchema = checkResultSchema.extend({
  expectedText: z.string(),
  actualText: z.string(),
});

export type CheckWritingResponse = z.infer<typeof checkWritingResponseSchema>;

export const checkSpeechResponseSchema = checkResultSchema.extend({
  expectedText: z.string(),
  transcript: z.string(),
});

export type CheckSpeechResponse = z.infer<typeof checkSpeechResponseSchema>;
