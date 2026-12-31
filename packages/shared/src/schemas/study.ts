import { z } from "zod";
import { learningItemSchema } from "./learning-items";
import { type LinguisticType, linguisticTypeSchema } from "./linguistic";
import { ratingSchema, srsStateSchema } from "./srs";

export const studyExerciseKindSchema = z.enum([
  "cloze",
  "multiple_choice",
  "short_answer",
]);

export type StudyExerciseKind = z.infer<typeof studyExerciseKindSchema>;

export const studyExerciseFormatSchema = z.enum([
  "collocation_cloze",
  "idiom_figurative_vs_literal",
  "false_friend_trap",
  "reduction_register_choice",
  "phrasal_verb_replace",
  "contextual_recall",
]);

export type StudyExerciseFormat = z.infer<typeof studyExerciseFormatSchema>;

export const studyOptionIdSchema = z.enum(["A", "B", "C", "D"]);
export type StudyOptionId = z.infer<typeof studyOptionIdSchema>;

export const studyOptionSchema = z.object({
  id: studyOptionIdSchema,
  text: z.string().trim().min(1).max(300),
});

export type StudyOption = z.infer<typeof studyOptionSchema>;

export const studyExerciseStatusSchema = z.enum([
  "pending",
  "answered",
  "superseded",
  "expired",
]);

export type StudyExerciseStatus = z.infer<typeof studyExerciseStatusSchema>;

const HTML_TAG = /<[^>]*>/;

function plainText(min: number, max: number) {
  return z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((value) => !HTML_TAG.test(value), {
      message: "HTML tags are not allowed",
    });
}

const promptText = plainText(1, 300);
const stemText = plainText(1, 1000);
const explanationText = plainText(1, 1000);
const acceptedAnswerText = plainText(1, 300);

function choiceRefinements(
  value: {
    kind: "cloze" | "multiple_choice";
    stem: string;
    options: StudyOption[];
    correctOptionId: StudyOptionId;
  },
  ctx: z.RefinementCtx,
): void {
  const ids = new Set(value.options.map((option) => option.id));
  if (ids.size !== value.options.length) {
    ctx.addIssue({
      code: "custom",
      message: "Option ids must be unique",
      path: ["options"],
    });
  }
  if (!ids.has(value.correctOptionId)) {
    ctx.addIssue({
      code: "custom",
      message: "correctOptionId must reference an option",
      path: ["correctOptionId"],
    });
  }
  if (value.kind === "cloze") {
    const placeholders = value.stem.match(/___/g)?.length ?? 0;
    if (placeholders !== 1) {
      ctx.addIssue({
        code: "custom",
        message: "A cloze stem must contain exactly one ___ placeholder",
        path: ["stem"],
      });
    }
  }
}

const modelOutputChoiceShape = {
  prompt: promptText,
  stem: stemText,
  options: z.array(studyOptionSchema).min(2).max(4),
  correctOptionId: studyOptionIdSchema,
  explanation: explanationText,
};

export const clozeModelOutputSchema = z
  .object({ kind: z.literal("cloze"), ...modelOutputChoiceShape })
  .superRefine((value, ctx) => choiceRefinements(value, ctx));

export const multipleChoiceModelOutputSchema = z
  .object({ kind: z.literal("multiple_choice"), ...modelOutputChoiceShape })
  .superRefine((value, ctx) => choiceRefinements(value, ctx));

export const shortAnswerModelOutputSchema = z
  .object({
    kind: z.literal("short_answer"),
    prompt: promptText,
    stem: stemText,
    acceptedAnswers: z.array(acceptedAnswerText).min(1).max(6),
    explanation: explanationText,
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.acceptedAnswers.forEach((answer, index) => {
      const key = answer
        .toLowerCase()
        .replace(/[.!?…]+$/u, "")
        .trim();
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          message: "Accepted answers must be unique",
          path: ["acceptedAnswers", index],
        });
      }
      seen.add(key);
    });
  });

export const studyExerciseModelOutputSchema = z.discriminatedUnion("kind", [
  clozeModelOutputSchema,
  multipleChoiceModelOutputSchema,
  shortAnswerModelOutputSchema,
]);

export type StudyExerciseModelOutput = z.infer<
  typeof studyExerciseModelOutputSchema
>;

const studyExercisePromptObject = z
  .object({
    prompt: promptText,
    stem: stemText,
    options: z.array(studyOptionSchema).min(2).max(4).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.options) {
      const ids = new Set(value.options.map((option) => option.id));
      if (ids.size !== value.options.length) {
        ctx.addIssue({
          code: "custom",
          message: "Option ids must be unique",
          path: ["options"],
        });
      }
    }
  });

/** Public prompt payload: never contains answer keys or explanations. */
export const studyExercisePromptSchema = studyExercisePromptObject;

export type StudyExercisePrompt = z.infer<typeof studyExercisePromptSchema>;

const studyExerciseAnswerKeyObject = z.union([
  z
    .object({
      correctOptionId: studyOptionIdSchema,
      explanation: explanationText,
    })
    .strict(),
  z
    .object({
      acceptedAnswers: z.array(acceptedAnswerText).min(1).max(6),
      explanation: explanationText,
    })
    .strict()
    .superRefine((value, ctx) => {
      const seen = new Set<string>();
      value.acceptedAnswers.forEach((answer, index) => {
        const key = answer
          .toLowerCase()
          .replace(/[.!?…]+$/u, "")
          .trim();
        if (seen.has(key)) {
          ctx.addIssue({
            code: "custom",
            message: "Accepted answers must be unique",
            path: ["acceptedAnswers", index],
          });
        }
        seen.add(key);
      });
    }),
]);

export const studyExerciseAnswerKeySchema = studyExerciseAnswerKeyObject;

export type StudyExerciseAnswerKey = z.infer<
  typeof studyExerciseAnswerKeySchema
>;

export const studyExerciseResultSchema = z
  .object({
    correct: z.boolean(),
    correctAnswer: z.string().trim().min(1).max(500),
    explanation: explanationText,
    rating: ratingSchema.optional(),
    /** SRS state after grading, persisted for idempotent answer replay. */
    srs: srsStateSchema.optional(),
  })
  .strict();

export type StudyExerciseResult = z.infer<typeof studyExerciseResultSchema>;

export const studyExercisePublicSchema = z
  .object({
    id: z.string().uuid(),
    itemId: z.string().uuid(),
    type: linguisticTypeSchema,
    format: studyExerciseFormatSchema,
    kind: studyExerciseKindSchema,
    prompt: promptText,
    stem: stemText,
    options: z.array(studyOptionSchema).min(2).max(4).optional(),
    expiresAt: z.iso.datetime({ offset: true }),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.kind === "short_answer") {
      if (value.options) {
        ctx.addIssue({
          code: "custom",
          message: "Short-answer exercises must not have options",
          path: ["options"],
        });
      }
      return;
    }
    if (!value.options) {
      ctx.addIssue({
        code: "custom",
        message: "Choice exercises require options",
        path: ["options"],
      });
      return;
    }
    const ids = new Set(value.options.map((option) => option.id));
    if (ids.size !== value.options.length) {
      ctx.addIssue({
        code: "custom",
        message: "Option ids must be unique",
        path: ["options"],
      });
    }
    if (value.kind === "cloze") {
      const placeholders = value.stem.match(/___/g)?.length ?? 0;
      if (placeholders !== 1) {
        ctx.addIssue({
          code: "custom",
          message: "A cloze stem must contain exactly one ___ placeholder",
          path: ["stem"],
        });
      }
    }
  });

export type StudyExercisePublic = z.infer<typeof studyExercisePublicSchema>;

export const studyAnswerRequestSchema = z
  .object({
    answer: z.string().trim().min(1).max(300),
  })
  .strict();

export type StudyAnswerRequest = z.infer<typeof studyAnswerRequestSchema>;

export const studyAnswerResponseSchema = z.object({
  correct: z.boolean(),
  correctAnswer: z.string(),
  explanation: z.string(),
  rating: ratingSchema,
  srs: srsStateSchema,
  reviewedToday: z.number().int().min(0),
  dailyLimit: z.number().int().min(5).max(20),
  dueCount: z.number().int().min(0),
});

export type StudyAnswerResponse = z.infer<typeof studyAnswerResponseSchema>;

export const studyQueueItemSchema = learningItemSchema;
export type StudyQueueItem = z.infer<typeof studyQueueItemSchema>;

export const studyQueueReasonSchema = z
  .enum(["NO_DUE", "DAILY_LIMIT_REACHED"])
  .nullable();

export type StudyQueueReason = z.infer<typeof studyQueueReasonSchema>;

export const studyQueueResponseSchema = z.object({
  items: z.array(studyQueueItemSchema),
  dueCount: z.number().int().min(0),
  reviewedToday: z.number().int().min(0),
  dailyLimit: z.number().int().min(5).max(20),
  remainingToday: z.number().int().min(0),
  reason: studyQueueReasonSchema,
});

export type StudyQueueResponse = z.infer<typeof studyQueueResponseSchema>;

/**
 * Item type → exercise format/kind mapping used when the study service builds
 * an exercise for a due item.
 */
export const STUDY_TYPE_FORMAT_MAP: Record<
  LinguisticType,
  { format: StudyExerciseFormat; kinds: StudyExerciseKind[] }
> = {
  VOCAB: {
    format: "contextual_recall",
    kinds: ["multiple_choice", "short_answer"],
  },
  PHRASAL_VERB: { format: "phrasal_verb_replace", kinds: ["short_answer"] },
  IDIOM: { format: "idiom_figurative_vs_literal", kinds: ["multiple_choice"] },
  COLLOCATION: { format: "collocation_cloze", kinds: ["cloze"] },
  SLANG: {
    format: "contextual_recall",
    kinds: ["multiple_choice", "short_answer"],
  },
  REDUCTION: {
    format: "reduction_register_choice",
    kinds: ["multiple_choice"],
  },
  CONTRACTION: {
    format: "contextual_recall",
    kinds: ["multiple_choice", "short_answer"],
  },
  FALSE_FRIEND: { format: "false_friend_trap", kinds: ["multiple_choice"] },
  TAG_QUESTION: {
    format: "contextual_recall",
    kinds: ["multiple_choice", "short_answer"],
  },
  COMPOUND_OR_BLEND: {
    format: "contextual_recall",
    kinds: ["multiple_choice", "short_answer"],
  },
};

/**
 * Model-output schema constrained to the exercise kind(s) allowed for the
 * requested item type, plus format-specific prompt rules. The requested type
 * comes from the item, not from the model, so validation runs here and feeds
 * the JSON repair loop when the model ignores the contract.
 */
export function studyExerciseModelOutputSchemaFor(type: LinguisticType) {
  const { format, kinds } = STUDY_TYPE_FORMAT_MAP[type];
  return studyExerciseModelOutputSchema.superRefine((value, ctx) => {
    if (!kinds.includes(value.kind)) {
      ctx.addIssue({
        code: "custom",
        message: `Exercise kind ${value.kind} is not allowed for ${type}; use ${kinds.join(" or ")}`,
        path: ["kind"],
      });
    }
    if (format === "false_friend_trap") {
      if (!value.stem.includes("{{term}}")) {
        ctx.addIssue({
          code: "custom",
          message: "false_friend_trap stem must contain {{term}}",
          path: ["stem"],
        });
      }
    }
  });
}
