import type {
  CheckResult,
  Level,
  PracticeSentence,
} from "@english-learning/shared";
import { levelSchema } from "@english-learning/shared";
import { generatePracticeSentence } from "../ai/ai.service";
import type { UserRow } from "../users/users.service";

const toLevel = (value: string): Level =>
  levelSchema.safeParse(value).success ? (value as Level) : "A1";

/** Random level-adapted sentence for the dictation exercise. */
export async function randomPracticeSentence(
  user: UserRow,
): Promise<PracticeSentence> {
  return generatePracticeSentence({
    userId: user.id,
    level: toLevel(user.englishLevel),
  });
}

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
  const actualWords = clean(actual).split(" ").filter(Boolean);

  const missedWords = expectedWords.filter((w) => !actualWords.includes(w));
  const matchedCount = expectedWords.length - missedWords.length;
  const score = Math.round(
    (matchedCount / Math.max(expectedWords.length, 1)) * 100,
  );

  return { score, passed: score >= 80, missedWords };
}
