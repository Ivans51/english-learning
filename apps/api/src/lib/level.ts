import type { Level } from "@english-learning/shared";
import { levelSchema } from "@english-learning/shared";

/** Coerce a stored level string to a valid CEFR level, defaulting to A1. */
export const toLevel = (value: string): Level => {
  const parsed = levelSchema.safeParse(value);
  return parsed.success ? parsed.data : "A1";
};

/** Normalize an optional stored level: invalid or missing values become null. */
export const toNullableLevel = (
  value: string | null | undefined,
): Level | null => {
  const parsed = levelSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};
