import {
  hasMetadataValue,
  type LinguisticMetadata,
  type LinguisticType,
  type RequiredMetadataKey,
  requiredMetadataKeys,
  type VaultMastery,
} from "@english-learning/shared";

export const VAULT_MASTERY_BANDS: VaultMastery[] = [
  "new",
  "learning",
  "review",
  "mastered",
];

/** Same boundaries the API uses for SQL mastery filters. */
export function masteryBand(level: number): VaultMastery {
  if (level <= 0) return "new";
  if (level <= 2) return "learning";
  if (level <= 4) return "review";
  return "mastered";
}

const OPTIONAL_METADATA_BY_TYPE: Record<LinguisticType, RequiredMetadataKey[]> =
  {
    VOCAB: ["pronunciation", "register", "notes"],
    PHRASAL_VERB: ["separable", "formalEquivalent", "pronunciation", "notes"],
    IDIOM: ["pronunciation", "register", "notes"],
    COLLOCATION: ["pronunciation", "register", "notes"],
    SLANG: ["pronunciation", "notes"],
    REDUCTION: ["pronunciation", "notes"],
    CONTRACTION: ["pronunciation", "notes"],
    FALSE_FRIEND: ["pronunciation", "notes"],
    TAG_QUESTION: ["pronunciation", "notes"],
    COMPOUND_OR_BLEND: ["pronunciation", "notes"],
  };

/** All metadata inputs shown for a type: required first, then optional extras. */
export function metadataFieldsForType(
  type: LinguisticType,
): RequiredMetadataKey[] {
  const keys: RequiredMetadataKey[] = [
    ...requiredMetadataKeys(type),
    ...OPTIONAL_METADATA_BY_TYPE[type],
  ];
  return [...new Set(keys)];
}

export function isMetadataFieldRequired(
  type: LinguisticType,
  key: RequiredMetadataKey,
): boolean {
  return requiredMetadataKeys(type).includes(key);
}

export type MetadataInputKind = "text" | "textarea" | "boolean" | "list";

export function metadataInputKind(key: RequiredMetadataKey): MetadataInputKind {
  if (key === "separable") return "boolean";
  if (key === "components") return "list";
  if (
    key === "literalMeaning" ||
    key === "figurativeMeaning" ||
    key === "formalEquivalent" ||
    key === "pattern" ||
    key === "trapMeaning" ||
    key === "actualMeaning" ||
    key === "formation" ||
    key === "notes"
  ) {
    return "textarea";
  }
  return "text";
}

export type MetadataEntry = {
  key: RequiredMetadataKey;
  value: string | boolean | string[];
};

/** Non-empty metadata entries in a stable, readable order. */
export function metadataEntries(metadata: LinguisticMetadata): MetadataEntry[] {
  const entries: MetadataEntry[] = [];
  for (const [key, value] of Object.entries(metadata) as Array<
    [RequiredMetadataKey, string | boolean | string[] | undefined]
  >) {
    if (value === undefined) continue;
    if (!hasMetadataValue(value)) continue;
    if (typeof value === "string") {
      entries.push({ key, value: value.trim() });
    } else if (Array.isArray(value)) {
      const cleaned = value.filter((item) => item.trim().length > 0);
      if (cleaned.length > 0) entries.push({ key, value: cleaned });
    } else {
      entries.push({ key, value });
    }
  }
  return entries;
}

/** Form state is string-only so every input stays controlled and simple. */
export type MetadataDraft = Partial<Record<RequiredMetadataKey, string>>;

export function metadataToDraft(metadata: LinguisticMetadata): MetadataDraft {
  const draft: MetadataDraft = {};
  for (const [key, value] of Object.entries(metadata) as Array<
    [RequiredMetadataKey, string | boolean | string[] | undefined]
  >) {
    if (value === undefined) continue;
    if (typeof value === "boolean") draft[key] = value ? "true" : "false";
    else if (Array.isArray(value)) draft[key] = value.join(", ");
    else draft[key] = value;
  }
  return draft;
}

export function parseComponents(value: string): string[] {
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

/** Converts the string-only draft into the shared metadata shape. */
export function draftToMetadata(draft: MetadataDraft): LinguisticMetadata {
  const metadata: LinguisticMetadata = {};
  for (const [key, raw] of Object.entries(draft) as Array<
    [RequiredMetadataKey, string | undefined]
  >) {
    if (raw === undefined) continue;
    const value = raw.trim();
    if (!value) continue;
    if (key === "separable") {
      if (value === "true") metadata.separable = true;
      else if (value === "false") metadata.separable = false;
    } else if (key === "components") {
      const components = parseComponents(value);
      if (components.length > 0) metadata.components = components;
    } else {
      metadata[key] = value;
    }
  }
  return metadata;
}

/** Missing required metadata keys for the draft, in schema order. */
export function missingRequiredMetadata(
  type: LinguisticType,
  draft: MetadataDraft,
): RequiredMetadataKey[] {
  return requiredMetadataKeys(type).filter((key) => {
    const value = draft[key]?.trim();
    return !value;
  });
}

export type NextReviewInfo =
  | { kind: "due" | "today" | "tomorrow"; days: number; date: Date }
  | { kind: "inDays"; days: number; date: Date };

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Classifies a review timestamp relative to `now` (calendar-day based). */
export function describeNextReview(
  nextReviewAt: string | Date,
  now: Date = new Date(),
): NextReviewInfo {
  const date =
    typeof nextReviewAt === "string" ? new Date(nextReviewAt) : nextReviewAt;
  if (date.getTime() <= now.getTime()) {
    return { kind: "due", days: 0, date };
  }
  const days = Math.round(
    (startOfDay(date).getTime() - startOfDay(now).getTime()) / DAY_MS,
  );
  if (days <= 0) return { kind: "today", days: 0, date };
  if (days === 1) return { kind: "tomorrow", days: 1, date };
  return { kind: "inDays", days, date };
}

/** Date-only display used alongside the relative next-review hint. */
export function formatReviewDate(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date);
}
