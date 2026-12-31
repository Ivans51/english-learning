// TEMPORARY COMPILE SHIM: untouched frontend imports this legacy schema until the clean-slate UI phase replaces it. Backend must not import it.
import { z } from "zod";
import { wordExplanationSchema } from "./ai";
import { categorySchema } from "./category";
import { checkTypeSchema } from "./legacy-study";
import { levelSchema } from "./level";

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
  level: levelSchema.nullable(),
  sortOrder: z.number().int(),
  progress: z
    .object({
      status: z.enum(["new", "learning", "mastered"]),
      isFavorite: z.boolean(),
      masteryScore: z.number().int().min(0).max(100),
      checksPassed: z.array(checkTypeSchema),
    })
    .nullable(),
  aiExplanation: wordExplanationSchema.nullable(),
  createdAt: z.string(),
});

/** POST /api/words — "Registrar palabras". */
export const createWordSchema = z.object({
  term: z.string().trim().min(1).max(80),
  translation: z.string().trim().max(200).optional(),
  phonetic: z.string().trim().max(120).optional(),
  categoryId: z.string().uuid().optional(),
  level: levelSchema.optional(),
  sortOrder: z.number().int().optional(),
});

/** PATCH /api/words/:id — edits a word the student registered themselves. */
export const updateWordSchema = z.object({
  term: z.string().trim().min(1).max(80),
  translation: z.string().trim().max(200).optional(),
  phonetic: z.string().trim().max(120).optional(),
  categoryId: z.string().uuid().nullable().optional(),
});

/**
 * Strict query-string boolean: only `"true"` and `"false"` are valid, omission
 * means `false`, and any other value fails validation (400 in the API). This
 * avoids `z.coerce.boolean()` treating the string `"false"` as truthy.
 */
const strictQueryBoolean = z
  .enum(["true", "false"])
  .optional()
  .transform((value) => value === "true");

/** GET /api/words?category=phrasal-verbs&q=give&scope=all&page=1&limit=50&hideMastered=false */
export const wordsQuerySchema = z.object({
  category: z.string().trim().min(1).max(80).optional(),
  q: z.string().trim().min(1).max(80).optional(),
  scope: z.enum(["all", "official", "mine"]).default("all"),
  hideMastered: strictQueryBoolean,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

/** Paginated words response with total count. */
export const wordsResponseSchema = z.object({
  words: z.array(wordSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
});

/** DELETE /api/words/:id */
export const deleteWordResponseSchema = z.object({
  success: z.boolean(),
});

/** GET /api/study/random — batch of visible words for a training session. */
export const studyRandomResponseSchema = z.object({
  words: z.array(wordSchema),
});

export type Word = z.infer<typeof wordSchema>;
export type WordsResponse = z.infer<typeof wordsResponseSchema>;
export type DeleteWordResponse = z.infer<typeof deleteWordResponseSchema>;
export type StudyRandomResponse = z.infer<typeof studyRandomResponseSchema>;
export type CreateWordInput = z.infer<typeof createWordSchema>;
export type UpdateWordInput = z.infer<typeof updateWordSchema>;

/** POST /api/words/complete — AI fills translation + phonetic for a term. */
export const completeWordRequestSchema = z.object({
  term: z.string().trim().min(1).max(80),
  categories: z.array(z.string().trim().min(1).max(80)).optional(),
});

export type CompleteWordRequest = z.infer<typeof completeWordRequestSchema>;

export const completeWordResponseSchema = z.object({
  translation: z.string(),
  phonetic: z.string(),
  category: z.string(),
  explanation: wordExplanationSchema,
});

export type CompleteWordResponse = z.infer<typeof completeWordResponseSchema>;
export type WordsQuery = z.infer<typeof wordsQuerySchema>;
