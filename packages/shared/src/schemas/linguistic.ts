import { z } from "zod";

/** The ten linguistic item classes supported by the clean-slate model. */
export const linguisticTypeSchema = z.enum([
  "VOCAB",
  "PHRASAL_VERB",
  "IDIOM",
  "COLLOCATION",
  "SLANG",
  "REDUCTION",
  "CONTRACTION",
  "FALSE_FRIEND",
  "TAG_QUESTION",
  "COMPOUND_OR_BLEND",
]);

export type LinguisticType = z.infer<typeof linguisticTypeSchema>;

const shortText = z.string().trim().min(1).max(80);
const mediumText = z.string().trim().min(1).max(200);
const longText = z.string().trim().min(1).max(400);

/**
 * Type-specific metadata stored on `learning_items.metadata`. Every field is
 * optional at the storage layer; `validateLinguisticMetadata` enforces the
 * minimum required fields for each `LinguisticType`.
 */
export const linguisticMetadataSchema = z
  .object({
    register: shortText.optional(),
    partOfSpeech: shortText.optional(),
    pronunciation: z.string().trim().min(1).max(160).optional(),
    literalMeaning: longText.optional(),
    figurativeMeaning: longText.optional(),
    fullForm: mediumText.optional(),
    baseVerb: z.string().trim().min(1).max(100).optional(),
    formalEquivalent: mediumText.optional(),
    separable: z.boolean().optional(),
    pattern: mediumText.optional(),
    trapMeaning: longText.optional(),
    actualMeaning: longText.optional(),
    components: z.array(shortText).min(2).max(4).optional(),
    formation: mediumText.optional(),
    anchorAuxiliary: shortText.optional(),
    polarity: shortText.optional(),
    notes: z.string().trim().min(1).max(600).optional(),
  })
  .strict();

export type LinguisticMetadata = z.infer<typeof linguisticMetadataSchema>;

export type RequiredMetadataKey = keyof LinguisticMetadata;

const REQUIRED_METADATA: Record<LinguisticType, RequiredMetadataKey[]> = {
  VOCAB: ["partOfSpeech"],
  PHRASAL_VERB: ["baseVerb"],
  IDIOM: ["literalMeaning", "figurativeMeaning"],
  COLLOCATION: ["pattern"],
  SLANG: ["register"],
  REDUCTION: ["fullForm"],
  CONTRACTION: ["fullForm"],
  FALSE_FRIEND: ["trapMeaning", "actualMeaning"],
  TAG_QUESTION: ["anchorAuxiliary", "polarity"],
  COMPOUND_OR_BLEND: ["components", "formation"],
};

export function hasMetadataValue(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

/** Required metadata keys for a linguistic type (order preserved). */
export function requiredMetadataKeys(
  type: LinguisticType,
): RequiredMetadataKey[] {
  return [...REQUIRED_METADATA[type]];
}

/**
 * Returns human-readable issues for missing type-specific metadata fields.
 * An empty array means the metadata satisfies the minimum for `type`.
 */
export function validateLinguisticMetadata(
  type: LinguisticType,
  metadata: LinguisticMetadata,
): string[] {
  const issues: string[] = [];
  for (const key of REQUIRED_METADATA[type]) {
    if (!hasMetadataValue(metadata[key])) {
      issues.push(`metadata.${key} is required for ${type}`);
    }
  }
  return issues;
}

export function isLinguisticMetadataComplete(
  type: LinguisticType,
  metadata: LinguisticMetadata,
): boolean {
  return validateLinguisticMetadata(type, metadata).length === 0;
}

// Sentence punctuation stripped only for short-answer comparison.
const APOSTROPHES = /[\u2018\u2019\u201B\u2032\u02BC\u0060\u00B4]/g;

function normalizeBase(value: string): string {
  return value
    .normalize("NFKC")
    .replace(APOSTROPHES, "'")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

/** Canonical dictionary lookup / uniqueness key for a learning item term. */
export function normalizeTerm(value: string): string {
  return normalizeBase(value);
}

/**
 * Canonical dedupe key for a context sentence. The SQL expression index on
 * `item_contexts` mirrors this transformation.
 */
export function normalizeSentence(value: string): string {
  return normalizeBase(value);
}

/** Canonical comparison key for short-answer grading. */
export function normalizeShortAnswer(value: string): string {
  return normalizeBase(value)
    .replace(/[.!?…]+$/u, "")
    .trim();
}
