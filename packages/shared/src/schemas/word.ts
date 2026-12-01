import { z } from "zod";
import { wordExplanationSchema } from "./ai";
import { categorySchema } from "./category";

/**
 * A word, as the API returns it.
 *
 * `userId` tells the two kinds apart: `null` = official catalog word (visible
 * to everyone), a UUID = a word a student registered themselves (visible only
 * to them). `userWordProgress` holds each student's own state for it.
 */
export const wordSchema = z.object({
  id: z.string().uuid(),
  term: z.string(),
  translation: z.string().nullable(),
  phonetic: z.string().nullable(),
  audioUrl: z.string().nullable(),
  categoryId: z.string().uuid().nullable(),
  category: categorySchema.nullable(),
  userId: z.string().uuid().nullable(),
  aiExplanation: wordExplanationSchema.nullable(),
  createdAt: z.string(),
});

/** POST /api/words — "Registrar palabras". */
export const createWordSchema = z.object({
  term: z.string().trim().min(1).max(80),
  translation: z.string().trim().max(200).optional(),
  phonetic: z.string().trim().max(120).optional(),
  categoryId: z.string().uuid().optional(),
});

/** GET /api/words?category=phrasal-verbs&q=give */
export const wordsQuerySchema = z.object({
  category: z.string().trim().min(1).max(80).optional(),
  q: z.string().trim().min(1).max(80).optional(),
});

export type Word = z.infer<typeof wordSchema>;
export type CreateWordInput = z.infer<typeof createWordSchema>;
export type WordsQuery = z.infer<typeof wordsQuerySchema>;
