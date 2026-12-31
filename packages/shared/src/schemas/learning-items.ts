import { z } from "zod";
import {
  linguisticMetadataSchema,
  linguisticTypeSchema,
  validateLinguisticMetadata,
} from "./linguistic";
import { srsStateSchema } from "./srs";

export const learningItemSourceSchema = z.enum([
  "analyzer",
  "discovery",
  "manual",
]);

export type LearningItemSource = z.infer<typeof learningItemSourceSchema>;

const datetimeString = z.iso.datetime({ offset: true });

export const contextInputSchema = z.object({
  sentence: z.string().trim().min(1).max(500),
  translation: z.string().trim().min(1).max(500).nullable().optional(),
  targetSurface: z.string().trim().min(1).max(120),
});

export type ContextInput = z.infer<typeof contextInputSchema>;

export const learningItemContextSchema = contextInputSchema.extend({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  itemId: z.string().uuid(),
  source: learningItemSourceSchema,
  createdAt: datetimeString,
});

export type LearningItemContext = z.infer<typeof learningItemContextSchema>;

/** Manual save contract; the server derives `normalizedTerm`. */
export const saveLearningItemSchema = z
  .object({
    term: z.string().trim().min(1).max(120),
    translation: z.string().trim().min(1).max(300),
    type: linguisticTypeSchema,
    phonetic: z.string().trim().min(1).max(160).nullable().optional(),
    metadata: linguisticMetadataSchema.default({}),
    source: learningItemSourceSchema,
    context: contextInputSchema.optional(),
  })
  .superRefine((value, ctx) => {
    for (const message of validateLinguisticMetadata(
      value.type,
      value.metadata,
    )) {
      ctx.addIssue({ code: "custom", message, path: ["metadata"] });
    }
  });

export type SaveLearningItemInput = z.infer<typeof saveLearningItemSchema>;

/** Patch editable fields; cross-field metadata is checked when both appear. */
export const updateLearningItemSchema = z
  .object({
    term: z.string().trim().min(1).max(120).optional(),
    translation: z.string().trim().min(1).max(300).optional(),
    phonetic: z.string().trim().min(1).max(160).nullable().optional(),
    type: linguisticTypeSchema.optional(),
    metadata: linguisticMetadataSchema.optional(),
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    { message: "At least one field is required" },
  )
  .superRefine((value, ctx) => {
    if (!value.type || !value.metadata) return;
    for (const message of validateLinguisticMetadata(
      value.type,
      value.metadata,
    )) {
      ctx.addIssue({ code: "custom", message, path: ["metadata"] });
    }
  });

export type UpdateLearningItemInput = z.infer<typeof updateLearningItemSchema>;

export const setLearningItemArchivedSchema = z
  .object({
    archived: z.boolean(),
  })
  .strict();

export type SetLearningItemArchivedInput = z.infer<
  typeof setLearningItemArchivedSchema
>;

export const learningItemSchema = z.object({
  id: z.string().uuid(),
  term: z.string(),
  normalizedTerm: z.string(),
  translation: z.string(),
  phonetic: z.string().nullable(),
  type: linguisticTypeSchema,
  metadata: linguisticMetadataSchema,
  source: learningItemSourceSchema,
  srs: srsStateSchema,
  contexts: z.array(learningItemContextSchema),
  archivedAt: datetimeString.nullable(),
  createdAt: datetimeString,
  updatedAt: datetimeString,
});

export type LearningItem = z.infer<typeof learningItemSchema>;

export const vaultMasterySchema = z.enum([
  "new",
  "learning",
  "review",
  "mastered",
]);

export type VaultMastery = z.infer<typeof vaultMasterySchema>;

export const vaultQuerySchema = z.object({
  q: z.string().trim().min(1).max(80).optional(),
  type: linguisticTypeSchema.optional(),
  mastery: vaultMasterySchema.optional(),
  status: z.enum(["active", "archived", "all"]).default("active"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type VaultQuery = z.infer<typeof vaultQuerySchema>;

export const vaultResponseSchema = z.object({
  items: z.array(learningItemSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
});

export type VaultResponse = z.infer<typeof vaultResponseSchema>;
