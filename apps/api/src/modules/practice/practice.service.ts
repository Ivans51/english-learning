import type { CheckResult } from "@english-learning/shared";

/** Lowercase, strip punctuation, collapse whitespace. */
const clean = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^\w\s']/g, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Word-overlap score between the expected sentence and what the student
 * wrote or said. `passed` at >= 80% of the expected words matched.
 */
export function compareSentences(
  expected: string,
  actual: string,
): CheckResult {
  const expectedWords = clean(expected).split(" ").filter(Boolean);
  const actualWords = new Set(clean(actual).split(" ").filter(Boolean));

  const missedWords = expectedWords.filter((w) => !actualWords.has(w));
  const matchedCount = expectedWords.length - missedWords.length;
  const score = Math.round(
    (matchedCount / Math.max(expectedWords.length, 1)) * 100,
  );

  return { score, passed: score >= 80, missedWords };
}
