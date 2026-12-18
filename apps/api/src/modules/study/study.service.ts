import { createHmac, randomBytes } from "node:crypto";
import type {
  AiEvaluation,
  CompleteStudyInput,
  EvaluateExerciseInput,
  EvaluateSpeechResponse,
  ExplanationLanguage,
  Level,
  SetStudyStatusInput,
  StudyDifficulty,
  StudyPack,
  StudyRandomQuery,
  TranslationDirection,
  Word,
} from "@english-learning/shared";
import {
  levelSchema,
  STUDY_MODE_TO_CHECK,
  STUDY_PASS_AVERAGE,
  studyAverage,
} from "@english-learning/shared";
import { and, eq, isNull, notInArray, or, type SQL, sql } from "drizzle-orm";
import { getDb } from "../../db";
import {
  categories,
  personalWordExplanations,
  userWordExplanations,
  userWordProgress,
  words,
} from "../../db/schema";
import { transcribeAudio } from "../../lib/cloudflare";
import { HttpError } from "../../lib/errors";
import {
  evaluateStudyExercise,
  evaluateStudySpeech,
  generateStudyPack,
} from "../ai/ai.service";
import { getActiveProviderConfig } from "../providers/providers.service";
import type { UserRow } from "../users/users.service";
import {
  canSee,
  findWordWithCategory,
  toPublicWord,
  toPublicWordForUser,
  visibleWordExplanation,
} from "../words/words.service";

const toLevel = (value: string): Level =>
  levelSchema.safeParse(value).success ? (value as Level) : "A1";

/** Load a word the caller may see, or 404 (never confirms others' words). */
async function requireVisibleWord(userId: string, wordId: string) {
  const found = await findWordWithCategory(wordId);
  if (!found || !canSee(found.word, userId)) {
    throw new HttpError(404, "NOT_FOUND", "Word not found");
  }
  return found;
}

/**
 * GET /api/study/random — a batch of visible words in random order.
 * `category`/`level` of `"all"` (or omitted) narrows nothing, so user words
 * without a level are included then. `excludeIds` drops this session's words.
 */
export async function listRandomStudyWords(
  user: UserRow,
  query: StudyRandomQuery,
): Promise<Word[]> {
  const db = getDb();
  if (query.wordId) {
    const found = await requireVisibleWord(user.id, query.wordId);
    const [progress] = await db
      .select()
      .from(userWordProgress)
      .where(
        and(
          eq(userWordProgress.wordId, query.wordId),
          eq(userWordProgress.userId, user.id),
        ),
      );
    return [
      await toPublicWordForUser(
        user,
        found.word,
        found.category,
        progress ?? null,
      ),
    ];
  }
  const conditions: (SQL | undefined)[] = [
    or(isNull(words.userId), eq(words.userId, user.id)),
  ];

  if (query.category && query.category !== "all") {
    const [category] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.slug, query.category));
    if (!category) return [];
    conditions.push(eq(words.categoryId, category.id));
  }
  if (query.level && query.level !== "all") {
    conditions.push(eq(words.level, query.level));
  }
  if (query.excludeIds.length > 0) {
    conditions.push(notInArray(words.id, query.excludeIds));
  }

  const rows = await db
    .select({
      word: words,
      category: categories,
      progress: userWordProgress,
      personal: personalWordExplanations.content,
      userExplanation: userWordExplanations.explanation,
    })
    .from(words)
    .leftJoin(categories, eq(words.categoryId, categories.id))
    .leftJoin(
      userWordProgress,
      and(
        eq(userWordProgress.wordId, words.id),
        eq(userWordProgress.userId, user.id),
      ),
    )
    .leftJoin(
      personalWordExplanations,
      and(
        eq(personalWordExplanations.wordId, words.id),
        eq(personalWordExplanations.userId, user.id),
      ),
    )
    .leftJoin(
      userWordExplanations,
      and(
        eq(userWordExplanations.wordId, words.id),
        eq(userWordExplanations.userId, user.id),
      ),
    )
    .where(and(...conditions))
    .orderBy(sql`RANDOM()`)
    .limit(query.limit);

  return rows.map(({ word, category, progress, personal, userExplanation }) =>
    toPublicWord(
      word,
      category,
      progress ?? null,
      visibleWordExplanation(word, personal, userExplanation),
    ),
  );
}

// Keep one in-memory pack per account and exercise, tagged with its provider.
const packCache = new Map<
  string,
  { providerRevision: string | null; pack: StudyPack }
>();
const providerRevisionKey = randomBytes(32);

/** POST /api/study/:wordId/pack — one Mistral call seeds Tabs 2–4. */
export async function getStudyPack(
  user: UserRow,
  wordId: string,
  direction?: TranslationDirection,
  options?: { fresh?: boolean; level?: Level; difficulty?: StudyDifficulty },
): Promise<StudyPack> {
  const found = await requireVisibleWord(user.id, wordId);
  const dir: TranslationDirection =
    direction ?? (Math.random() < 0.5 ? "en-es" : "es-en");
  // Training level filter wins over the profile level for generation.
  const level = options?.level ?? toLevel(user.englishLevel);
  // Chosen difficulty (Beginner/Intermediate/Hard) overrides the level's
  // guidance in the prompt; keyed separately so packs don't leak across it.
  const difficulty = options?.difficulty;
  const provider = await getActiveProviderConfig(user.id);
  // Bind to the exact configuration used for generation, including changes
  // within the same timestamp, without retaining the credential in the cache.
  const providerRevision = provider
    ? createHmac("sha256", providerRevisionKey)
        .update(
          JSON.stringify([
            provider.id,
            provider.updatedAt,
            provider.baseUrl,
            provider.model,
            provider.apiKey,
          ]),
        )
        .digest("hex")
    : null;
  const key = `${user.id}:${wordId}:${dir}:${level}:${difficulty ?? "auto"}`;
  // `fresh` (Regenerate button) bypasses the cache and replaces the entry.
  const cached = options?.fresh ? undefined : packCache.get(key);
  if (cached?.providerRevision === providerRevision) return cached.pack;

  const pack = await generateStudyPack({
    userId: user.id,
    level,
    term: found.word.term,
    translation: found.word.translation,
    direction: dir,
    difficulty,
    provider,
  });
  packCache.set(key, { providerRevision, pack });
  return pack;
}

/** POST /api/study/:wordId/evaluate — Tabs 1–3 graded by Mistral. */
export async function evaluateExercise(
  user: UserRow,
  wordId: string,
  input: EvaluateExerciseInput,
): Promise<AiEvaluation> {
  const found = await requireVisibleWord(user.id, wordId);
  return evaluateStudyExercise({
    ...input,
    userId: user.id,
    level: input.level ?? toLevel(user.englishLevel),
    term: found.word.term,
    knownTranslation: found.word.translation,
  });
}

/**
 * POST /api/study/:wordId/evaluate-speech — Tab 4.
 * Whisper transcribes first; Mistral grades expected vs transcript.
 */
export async function evaluateSpeech(
  user: UserRow,
  wordId: string,
  audio: File,
  expectedSentence: string,
  language?: ExplanationLanguage,
  level?: Level,
  difficulty?: StudyDifficulty,
): Promise<EvaluateSpeechResponse> {
  await requireVisibleWord(user.id, wordId);
  const transcript = await transcribeAudio(audio);
  if (!transcript.trim()) {
    return {
      isCorrect: false,
      score: 0,
      explanation:
        language === "en"
          ? "No words were heard. Move closer to the microphone and try again."
          : "No se escuchó ninguna palabra. Acércate al micrófono e inténtalo de nuevo.",
      transcript,
    };
  }
  const evaluation = await evaluateStudySpeech({
    userId: user.id,
    level: level ?? toLevel(user.englishLevel),
    expectedSentence,
    transcript,
    language,
    difficulty,
  });
  return { ...evaluation, transcript };
}

/**
 * POST /api/study/:wordId/complete — both systems synced:
 * `masteryScore` = rounded average of the 4 tabs, `status` = mastered
 * (average >= 60 is enforced by schema + re-checked here), and any tab at
 * >= 60 adds its mapped check to `checksPassed` (union, never regresses).
 */
export async function completeStudy(
  user: UserRow,
  wordId: string,
  input: CompleteStudyInput,
): Promise<Word> {
  const average = studyAverage(input.scores);
  if (average < STUDY_PASS_AVERAGE) {
    throw new HttpError(
      400,
      "SCORE_TOO_LOW",
      "Average score must be at least 60",
    );
  }
  const found = await requireVisibleWord(user.id, wordId);
  const db = getDb();

  const [existing] = await db
    .select()
    .from(userWordProgress)
    .where(
      and(
        eq(userWordProgress.userId, user.id),
        eq(userWordProgress.wordId, wordId),
      ),
    );

  const credited = (
    Object.keys(input.scores) as Array<keyof typeof input.scores>
  )
    .filter((mode) => input.scores[mode] >= STUDY_PASS_AVERAGE)
    .map((mode) => STUDY_MODE_TO_CHECK[mode]);
  const checksPassed = [
    ...new Set([...(existing?.checksPassed ?? []), ...credited]),
  ];
  const now = new Date();

  let row: typeof userWordProgress.$inferSelect | undefined;
  if (existing) {
    [row] = await db
      .update(userWordProgress)
      .set({
        checksPassed,
        masteryScore: average,
        status: "mastered",
        timesReviewed: existing.timesReviewed + 1,
        lastReviewedAt: now,
      })
      .where(eq(userWordProgress.id, existing.id))
      .returning();
  } else {
    [row] = await db
      .insert(userWordProgress)
      .values({
        userId: user.id,
        wordId,
        checksPassed,
        masteryScore: average,
        status: "mastered",
        timesReviewed: 1,
        lastReviewedAt: now,
      })
      .returning();
  }

  return toPublicWordForUser(user, found.word, found.category, row ?? null);
}

/**
 * POST /api/study/:wordId/status — manual toggle from the word box
 * ("I know this word"). Sets `status` only; graded `masteryScore` and
 * `checksPassed` are preserved, so a later graded action re-derives status.
 */
export async function setStudyStatus(
  user: UserRow,
  wordId: string,
  input: SetStudyStatusInput,
): Promise<Word> {
  const found = await requireVisibleWord(user.id, wordId);
  const db = getDb();

  const [existing] = await db
    .select()
    .from(userWordProgress)
    .where(
      and(
        eq(userWordProgress.userId, user.id),
        eq(userWordProgress.wordId, wordId),
      ),
    );

  let row: typeof userWordProgress.$inferSelect | undefined;
  if (existing) {
    [row] = await db
      .update(userWordProgress)
      .set({ status: input.status })
      .where(eq(userWordProgress.id, existing.id))
      .returning();
  } else {
    [row] = await db
      .insert(userWordProgress)
      .values({
        userId: user.id,
        wordId,
        status: input.status,
      })
      .returning();
  }

  return toPublicWordForUser(user, found.word, found.category, row ?? null);
}
