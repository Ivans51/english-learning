import { z } from "zod";

/**
 * Practice exercise contracts (Cloudflare TTS + STT + AI meaning check).
 *
 * The student types or says an attempt and the API scores it by word overlap
 * (writing/speech) or grades the meaning with AI.
 */

/** A generated practice sentence, as Mistral returns it. */
export const practiceSentenceSchema = z.object({
  text: z.string(),
  translation: z.string(),
});

export type PracticeSentence = z.infer<typeof practiceSentenceSchema>;

/** POST /api/practice/tts — long enough for a 1-3 sentence tutor reply. */
export const ttsRequestSchema = z.object({
  text: z.string().trim().min(1).max(400),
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

/** POST /api/practice/check-meaning — AI-graded "what does this word mean?". */
export const checkMeaningRequestSchema = z.object({
  term: z.string().min(1).max(200),
  expected: z.string().min(1).max(500),
  actual: z.string().min(1).max(500),
});

export type CheckMeaningRequest = z.infer<typeof checkMeaningRequestSchema>;

export const checkMeaningResponseSchema = z.object({
  passed: z.boolean(),
  feedback: z.string(),
});

export type CheckMeaningResponse = z.infer<typeof checkMeaningResponseSchema>;

export const checkSpeechResponseSchema = checkResultSchema.extend({
  expectedText: z.string(),
  transcript: z.string(),
});

export type CheckSpeechResponse = z.infer<typeof checkSpeechResponseSchema>;
