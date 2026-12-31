// TEMPORARY COMPILE SHIM: untouched frontend imports this legacy schema until the clean-slate UI phase replaces it. Backend must not import it.
import { z } from "zod";

/** Detects whether a text is English or Spanish. */
export const detectSourceResponseSchema = z.object({
  source: z.enum(["en", "es"]),
});

export type DetectSourceResponse = z.infer<typeof detectSourceResponseSchema>;

/**
 * POST /api/translate — request body.
 */
export const translateRequestSchema = z.object({
  text: z.string().trim().min(1).max(5000),
  source: z.enum(["auto", "en", "es"]).default("auto"),
  target: z.enum(["en", "es"]).default("es"),
});

export type TranslateRequest = z.infer<typeof translateRequestSchema>;

/**
 * Response from /api/translate — multiple alternative translations plus optional metadata
 * (phonetic + category) for the *English side* so it can be saved directly.
 */
export const translateResponseSchema = z.object({
  detectedSource: z.enum(["en", "es"]),
  translations: z.array(z.string()).min(1),
  phonetic: z.string().nullable(),
  category: z.string().nullable(),
  partOfSpeech: z.string().nullable(),
});

export type TranslateResponse = z.infer<typeof translateResponseSchema>;
