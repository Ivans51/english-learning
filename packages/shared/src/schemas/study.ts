import { z } from "zod";
import { levelSchema } from "./level";

/**
 * Study / "Validar conocimiento" contracts (PER-107).
 *
 * A student proves a word is mastered by passing up to five check types. The
 * four non-speaking checks are graded locally (free); "context" is validated by
 * the Mistral practice chat. These shapes are shared so the API validates the
 * request/response and the web renders the same types.
 */

export const checkTypeSchema = z.enum([
  "meaning",
  "listening",
  "writing",
  "context",
  "speaking",
]);

export type CheckType = z.infer<typeof checkTypeSchema>;

/** Set the persisted check set for one word — used when a study session completes. */
export const progressSetSchema = z.object({
  checks: z.array(checkTypeSchema),
});

export type ProgressSetInput = z.infer<typeof progressSetSchema>;

/** POST /api/words/:id/check — a locally-graded challenge result. */
export const progressCheckSchema = z.object({
  check: checkTypeSchema,
  passed: z.boolean(),
});

export type ProgressCheckInput = z.infer<typeof progressCheckSchema>;

/** One chat turn in the practice conversation. */
export const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(2000),
});

export type ChatMessage = z.infer<typeof chatMessageSchema>;

/** POST /api/words/:id/practice-chat — the server trims to the last N turns. */
export const practiceChatRequestSchema = z.object({
  messages: z.array(chatMessageSchema).min(1).max(50),
});

export type PracticeChatRequest = z.infer<typeof practiceChatRequestSchema>;

/** What Mistral must return each turn (JSON mode + Zod validated). */
export const practiceChatResponseSchema = z.object({
  reply: z.string(),
  passedValidation: z.boolean(),
});

export type PracticeChatResponse = z.infer<typeof practiceChatResponseSchema>;

// ─── Training view (`/study`, replaces StudySheet) ───────────────────────────
// One Mistral "pack" per word seeds translation + dictation + speaking; the
// four tabs are graded by Mistral into the same shape so the UI is uniform.
// The pack is NOT persisted in Neon (user choice): generated on demand and
// held by the client for the session.

export const studyModeSchema = z.enum([
  "definition",
  "translation",
  "dictation",
  "speaking",
]);

export type StudyMode = z.infer<typeof studyModeSchema>;

/**
 * Generation difficulty chosen in Training (Beginner / Intermediate / Hard).
 * Independent from the word's CEFR level: it steers how hard the generated
 * sentences are and how strictly answers are graded.
 */
export const studyDifficultySchema = z.enum([
  "beginner",
  "intermediate",
  "hard",
]);

export type StudyDifficulty = z.infer<typeof studyDifficultySchema>;

/** Tab → persisted check type, so completion syncs `checksPassed` too. */
export const STUDY_MODE_TO_CHECK: Record<StudyMode, CheckType> = {
  definition: "meaning",
  translation: "writing",
  dictation: "listening",
  speaking: "speaking",
};

export const STUDY_PASS_AVERAGE = 60;

/** Mean of the four tab scores, rounded — the value persisted as mastery. */
export function studyAverage(scores: {
  definition: number;
  translation: number;
  dictation: number;
  speaking: number;
}): number {
  return Math.round(
    (scores.definition +
      scores.translation +
      scores.dictation +
      scores.speaking) /
      4,
  );
}

const uuidList = z
  .string()
  .optional()
  .transform((value) =>
    (value ?? "")
      .split(",")
      .map((v) => v.trim())
      .filter((v) => z.string().uuid().safeParse(v).success),
  );

/** Filters for a training batch. `"all"` (or omitted) means no narrowing. */
export const studyFilterSchema = z.object({
  category: z.string().trim().min(1).max(80).optional(),
  level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2", "all"]).optional(),
});

export type StudyFilter = z.infer<typeof studyFilterSchema>;

/** GET /api/study/random?category=all&level=all&excludeIds=…&limit=10 */
export const studyRandomQuerySchema = studyFilterSchema.extend({
  excludeIds: uuidList.default([]),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  /** Deep link from a word card: return exactly this word (if visible). */
  wordId: z.string().uuid().optional(),
});

export type StudyRandomQuery = z.infer<typeof studyRandomQuerySchema>;

export const translationDirectionSchema = z.enum(["en-es", "es-en"]);

export type TranslationDirection = z.infer<typeof translationDirectionSchema>;

/** UI language the explanation should be written in (platform es/en toggle). */
export const explanationLanguageSchema = z.enum(["en", "es"]);

export type ExplanationLanguage = z.infer<typeof explanationLanguageSchema>;

/** The three sentences generated in one Mistral call per word (not persisted). */
export const studyPackSchema = z.object({
  translationPrompt: z.object({
    direction: translationDirectionSchema,
    sentence: z.string().trim().min(1).max(300),
    referenceAnswer: z.string().trim().min(1).max(300),
  }),
  dictationSentence: z.string().trim().min(1).max(300),
  speakingSentence: z.string().trim().min(1).max(300),
});

export type StudyPack = z.infer<typeof studyPackSchema>;

/** Uniform grading result for Tabs 1–4 (Mistral JSON mode + Zod). */
export const aiEvaluationSchema = z.object({
  isCorrect: z.boolean(),
  score: z.number().int().min(0).max(100),
  explanation: z.string(),
});

export type AiEvaluation = z.infer<typeof aiEvaluationSchema>;

/**
 * POST /api/study/:wordId/evaluate — Tabs 1–3.
 * `promptText` is the reference (term / sentence to translate / dictation
 * sentence); the server also loads the word itself as ground truth.
 */
export const evaluateExerciseSchema = z.object({
  mode: z.enum(["definition", "translation", "dictation"]),
  promptText: z.string().trim().min(1).max(500),
  userAnswer: z.string().trim().min(1).max(500),
  direction: translationDirectionSchema.optional(),
  /** Translation tab only: the pack's expected translation, when known. */
  referenceAnswer: z.string().trim().min(1).max(500).optional(),
  /** Language for the explanation text; defaults to Spanish on the server. */
  language: explanationLanguageSchema.optional(),
  /**
   * CEFR level chosen in the Training level filter; when set, the AI grades
   * at this level instead of the profile level.
   */
  level: levelSchema.optional(),
  /**
   * Generation difficulty (Beginner / Intermediate / Hard); when set, it wins
   * over `level` for grading strictness.
   */
  difficulty: studyDifficultySchema.optional(),
});

export type EvaluateExerciseInput = z.infer<typeof evaluateExerciseSchema>;

/** POST /api/study/:wordId/evaluate-speech response — Tab 4 + heard text. */
export const evaluateSpeechResponseSchema = aiEvaluationSchema.extend({
  transcript: z.string(),
});

export type EvaluateSpeechResponse = z.infer<
  typeof evaluateSpeechResponseSchema
>;

const tabScore = z.number().int().min(0).max(100);

/** POST /api/study/:wordId/complete — rejected unless the mean is >= 60. */
export const completeStudySchema = z
  .object({
    scores: z.object({
      definition: tabScore,
      translation: tabScore,
      dictation: tabScore,
      speaking: tabScore,
    }),
  })
  .refine((value) => studyAverage(value.scores) >= STUDY_PASS_AVERAGE, {
    message: "Average score must be at least 60",
    path: ["scores"],
  });

export type CompleteStudyInput = z.infer<typeof completeStudySchema>;

export const wordStatusSchema = z.enum(["new", "learning", "mastered"]);

export type WordStatus = z.infer<typeof wordStatusSchema>;

/**
 * POST /api/study/:wordId/status — manual status toggle from the word header
 * ("I know this word"): sets `status` directly without touching the graded
 * `masteryScore`/`checksPassed`. The training UI toggles mastered ⇄ new.
 */
export const setStudyStatusSchema = z.object({
  status: wordStatusSchema,
});

export type SetStudyStatusInput = z.infer<typeof setStudyStatusSchema>;
