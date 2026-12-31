import type {
  CheckType,
  CreateWordInput,
  PracticeChatRequest,
  PracticeChatResponse,
  PracticeSentence,
  ProgressCheckInput,
  ProgressSetInput,
  UpdateWordInput,
  Word,
  WordExplanation,
  WordsQuery,
  WordsResponse,
} from "@english-learning/shared";
import {
  and,
  asc,
  desc,
  eq,
  ilike,
  isNull,
  ne,
  notExists,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { getDb } from "../../db";
import {
  categories,
  personalWordExplanations,
  userWordExplanations,
  userWordProgress,
  words,
} from "../../db/schema";
import { HttpError } from "../../lib/errors";
import { toLevel, toNullableLevel } from "../../lib/level";
import {
  generateWordExplanation,
  generateWordPracticeSentence,
  practiceChat,
} from "../ai/ai.service";
import type { UserRow } from "../users/users.service";

type WordRow = typeof words.$inferSelect;
type CategoryRow = typeof categories.$inferSelect;
type ProgressRow = typeof userWordProgress.$inferSelect;

/** Global words are for everyone; a user's own words are theirs alone. */
export const canSee = (row: WordRow, userId: string) =>
  row.userId === null || row.userId === userId;

/** `%` and `_` are LIKE wildcards — escape them so a search stays literal. */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

export function visibleWordExplanation(
  row: WordRow,
  personal?: WordExplanation | null,
  userExplanation?: WordExplanation | null,
) {
  // Legacy shared content has no trusted provenance.
  return (
    personal ??
    userExplanation ??
    (row.userId === null ? row.sharedExplanation : row.aiExplanation)
  );
}

type JoinedWordRow = {
  word: WordRow;
  category: CategoryRow | null;
  progress: ProgressRow | null;
  personal: WordExplanation | null;
  userExplanation: WordExplanation | null;
};

/** Base query for visible words with category, progress and per-user explanation joins. */
export const visibleWordRows = (userId: string) =>
  getDb()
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
        eq(userWordProgress.userId, userId),
      ),
    )
    .leftJoin(
      personalWordExplanations,
      and(
        eq(personalWordExplanations.wordId, words.id),
        eq(personalWordExplanations.userId, userId),
      ),
    )
    .leftJoin(
      userWordExplanations,
      and(
        eq(userWordExplanations.wordId, words.id),
        eq(userWordExplanations.userId, userId),
      ),
    );

export function toPublicWord(
  row: WordRow,
  category: CategoryRow | null,
  progress: ProgressRow | null,
  explanation = visibleWordExplanation(row),
): Word {
  return {
    id: row.id,
    term: row.term,
    translation: row.translation,
    phonetic: row.phonetic,
    audioUrl: row.audioUrl,
    categoryId: row.categoryId,
    category: category
      ? {
          id: category.id,
          slug: category.slug,
          name: category.name,
          description: category.description,
          icon: category.icon,
          sortOrder: category.sortOrder,
        }
      : null,
    userId: row.userId,
    level: toNullableLevel(row.level),
    sortOrder: row.sortOrder,
    progress: progress
      ? {
          status: progress.status as "new" | "learning" | "mastered",
          isFavorite: progress.isFavorite,
          masteryScore: progress.masteryScore,
          checksPassed: progress.checksPassed ?? [],
        }
      : null,
    aiExplanation: explanation,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toPublicJoinedWord(row: JoinedWordRow): Word {
  return toPublicWord(
    row.word,
    row.category,
    row.progress ?? null,
    visibleWordExplanation(row.word, row.personal, row.userExplanation),
  );
}

/**
 * Explanation visible to `user` for `row`: personal-provider output and the
 * per-student cache take precedence over trusted shared catalog content.
 */
export async function toPublicWordForUser(
  user: UserRow,
  row: WordRow,
  category: CategoryRow | null,
  progress: ProgressRow | null,
): Promise<Word> {
  let explanation: WordExplanation | null = null;
  if (row.userId === null) {
    const [cached] = await visibleWordRows(user.id)
      .where(eq(words.id, row.id))
      .limit(1);
    explanation = cached?.personal ?? cached?.userExplanation ?? null;
  }
  return toPublicWord(
    row,
    category,
    progress,
    visibleWordExplanation(row, explanation),
  );
}

export async function findWordWithCategory(id: string) {
  const [row] = await getDb()
    .select({ word: words, category: categories })
    .from(words)
    .leftJoin(categories, eq(words.categoryId, categories.id))
    .where(eq(words.id, id));
  return row ?? null;
}

/** Words the caller may see, optionally narrowed by category slug and search. */
export async function listWords(
  user: UserRow,
  query: Partial<WordsQuery>,
): Promise<WordsResponse> {
  const db = getDb();
  const scope = query.scope ?? "all";
  const page = query.page ?? 1;
  const limit = query.limit ?? 50;

  const conditions: (SQL | undefined)[] = [];

  if (scope === "official") {
    conditions.push(isNull(words.userId));
  } else if (scope === "mine") {
    conditions.push(eq(words.userId, user.id));
  } else {
    conditions.push(or(isNull(words.userId), eq(words.userId, user.id)));
  }

  if (query.category) {
    const [category] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.slug, query.category));
    if (!category) return { words: [], total: 0, page, limit }; // unknown filter narrows to nothing
    conditions.push(eq(words.categoryId, category.id));
  }

  if (query.q) {
    const pattern = `%${escapeLike(query.q)}%`;
    conditions.push(
      or(ilike(words.term, pattern), ilike(words.translation, pattern)),
    );
  }

  // Applied in SQL before count + pagination so both stay coherent. The web
  // list calls a word "mastered" when progress.status === "mastered"; a word
  // without a progress row is not mastered.
  if (query.hideMastered) {
    conditions.push(
      notExists(
        db
          .select({ id: userWordProgress.id })
          .from(userWordProgress)
          .where(
            and(
              eq(userWordProgress.wordId, words.id),
              eq(userWordProgress.userId, user.id),
              eq(userWordProgress.status, "mastered"),
            ),
          ),
      ),
    );
  }

  const whereClause = and(...conditions);

  // Get total count
  const [{ count: total }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(words)
    .where(whereClause);

  const rows = await visibleWordRows(user.id)
    .where(whereClause)
    // Newest first. The term tiebreak keeps pagination stable when several
    // words share a created_at timestamp (e.g. bulk inserts).
    .orderBy(desc(words.createdAt), asc(words.term))
    .limit(limit)
    .offset((page - 1) * limit);

  const wordsList = rows.map(toPublicJoinedWord);

  return { words: wordsList, total, page, limit };
}

/** "Registrar palabras": the word belongs to the student who registers it. */
export async function registerWord(
  user: UserRow,
  input: CreateWordInput,
): Promise<Word> {
  const db = getDb();
  const term = input.term.trim().toLowerCase();

  if (input.categoryId) {
    const [category] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, input.categoryId));
    if (!category)
      throw new HttpError(400, "UNKNOWN_CATEGORY", "Category not found");
  }

  const [existing] = await db
    .select({ id: words.id })
    .from(words)
    .where(
      and(
        eq(words.userId, user.id),
        sql`lower(${words.term}) = lower(${term})`,
      ),
    );
  if (existing)
    throw new HttpError(409, "WORD_EXISTS", "You already have this word");

  const [created] = await db
    .insert(words)
    .values({
      userId: user.id,
      categoryId: input.categoryId ?? null,
      term,
      translation: input.translation?.trim() || null,
      phonetic: input.phonetic?.trim() || null,
      level: input.level ?? null,
      sortOrder: input.sortOrder ?? 0,
    })
    .returning();
  if (!created) throw new HttpError(500, "INTERNAL", "Word could not be saved");

  const found = await findWordWithCategory(created.id);
  if (!found) throw new HttpError(500, "INTERNAL", "Word could not be loaded");

  // attach progress (none yet for a freshly registered word)
  return toPublicWord(found.word, found.category, null);
}

/**
 * DELETE /words/:id — only the student who registered a word may delete it.
 * Official catalog words (`userId` null) and other students' words answer 404,
 * so their existence is never confirmed to a stranger.
 */
export async function deleteWord(
  user: UserRow,
  wordId: string,
): Promise<{ success: boolean }> {
  const db = getDb();
  const [word] = await db.select().from(words).where(eq(words.id, wordId));
  if (!word || word.userId !== user.id) {
    throw new HttpError(404, "NOT_FOUND", "Word not found");
  }
  // Per-student progress references the word without a cascade, so remove it
  // first to avoid a foreign-key violation.
  await db.delete(userWordProgress).where(eq(userWordProgress.wordId, wordId));
  await db.delete(words).where(eq(words.id, wordId));
  return { success: true };
}

/**
 * PATCH /words/:id — only the student who registered a word may edit it.
 * Official catalog words (`userId` null) and other students' words answer 404,
 * so their existence is never confirmed to a stranger.
 */
export async function updateWord(
  user: UserRow,
  wordId: string,
  input: UpdateWordInput,
): Promise<Word> {
  const db = getDb();
  const [word] = await db.select().from(words).where(eq(words.id, wordId));
  if (!word || word.userId !== user.id) {
    throw new HttpError(404, "NOT_FOUND", "Word not found");
  }

  if (input.categoryId) {
    const [category] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, input.categoryId));
    if (!category)
      throw new HttpError(400, "UNKNOWN_CATEGORY", "Category not found");
  }

  const term = input.term.trim().toLowerCase();

  // Same rule as registering: only case-insensitive duplicates are rejected.
  const [duplicate] = await db
    .select({ id: words.id })
    .from(words)
    .where(
      and(
        eq(words.userId, user.id),
        sql`lower(${words.term}) = lower(${term})`,
        ne(words.id, wordId),
      ),
    );
  if (duplicate)
    throw new HttpError(409, "WORD_EXISTS", "You already have this word");

  await db
    .update(words)
    .set({
      term,
      // An omitted field keeps its value; an empty one clears it.
      translation:
        input.translation === undefined
          ? word.translation
          : input.translation.trim() || null,
      phonetic:
        input.phonetic === undefined
          ? word.phonetic
          : input.phonetic.trim() || null,
      categoryId:
        input.categoryId === undefined ? word.categoryId : input.categoryId,
    })
    .where(eq(words.id, wordId));

  const found = await findWordWithCategory(wordId);
  if (!found) throw new HttpError(500, "INTERNAL", "Word could not be loaded");

  const [progress] = await db
    .select()
    .from(userWordProgress)
    .where(
      and(
        eq(userWordProgress.wordId, wordId),
        eq(userWordProgress.userId, user.id),
      ),
    );

  return toPublicWord(found.word, found.category, progress ?? null);
}

/**
 * Reuse the caller's personal explanation or trusted shared one before
 * generating. Personal-provider output stays private; server output can be
 * shared, and generated official explanations are also cached per student.
 */
export async function explainWord(
  user: UserRow,
  wordId: string,
): Promise<Word> {
  const found = await findWordWithCategory(wordId);
  if (!found || !canSee(found.word, user.id)) {
    throw new HttpError(404, "NOT_FOUND", "Word not found");
  }
  const db = getDb();
  const [progress] = await db
    .select()
    .from(userWordProgress)
    .where(
      and(
        eq(userWordProgress.wordId, wordId),
        eq(userWordProgress.userId, user.id),
      ),
    );

  const isOfficial = found.word.userId === null;
  let personal: WordExplanation | null = null;
  let perStudent: WordExplanation | null = null;
  if (isOfficial) {
    const [personalRow] = await db
      .select({ content: personalWordExplanations.content })
      .from(personalWordExplanations)
      .where(
        and(
          eq(personalWordExplanations.wordId, wordId),
          eq(personalWordExplanations.userId, user.id),
        ),
      );
    const [perStudentRow] = await db
      .select({ explanation: userWordExplanations.explanation })
      .from(userWordExplanations)
      .where(
        and(
          eq(userWordExplanations.wordId, wordId),
          eq(userWordExplanations.userId, user.id),
        ),
      );
    personal = personalRow?.content ?? null;
    perStudent = perStudentRow?.explanation ?? null;
  }
  const cached = visibleWordExplanation(found.word, personal, perStudent);
  if (cached)
    return toPublicWord(found.word, found.category, progress ?? null, cached);

  const { data: explanation, providerSource } = await generateWordExplanation({
    userId: user.id,
    term: found.word.term,
    translation: found.word.translation,
    category: found.category?.name ?? null,
    level: toLevel(user.englishLevel),
  });

  if (isOfficial) {
    await db
      .insert(userWordExplanations)
      .values({ userId: user.id, wordId, explanation })
      .onConflictDoNothing();
    if (providerSource === "personal") {
      await db
        .insert(personalWordExplanations)
        .values({ userId: user.id, wordId, content: explanation })
        .onConflictDoNothing();
    } else {
      await db
        .update(words)
        .set({ sharedExplanation: explanation })
        .where(eq(words.id, wordId));
    }
  } else {
    await db
      .update(words)
      .set({ aiExplanation: explanation })
      .where(and(eq(words.id, wordId), eq(words.userId, user.id)));
  }

  return toPublicWord(
    found.word,
    found.category,
    progress ?? null,
    explanation,
  );
}

// ─── Study / mastery (PER-107) ───────────────────────────────────────────────

const statusFor = (
  score: number,
  checks: number,
): "new" | "learning" | "mastered" =>
  score >= 100 ? "mastered" : checks > 0 ? "learning" : "new";

/**
 * Credits one check type (max +25 each, capped at 100) and persists the result.
 * A repeated check never double-counts; `timesReviewed` still advances so a
 * later spaced-repetition scheduler has data.
 */
async function applyCheck(
  user: UserRow,
  wordId: string,
  check: CheckType,
  passed: boolean,
): Promise<Word> {
  const db = getDb();
  const found = await findWordWithCategory(wordId);
  if (!found || !canSee(found.word, user.id)) {
    throw new HttpError(404, "NOT_FOUND", "Word not found");
  }

  const [existing] = await db
    .select()
    .from(userWordProgress)
    .where(
      and(
        eq(userWordProgress.userId, user.id),
        eq(userWordProgress.wordId, wordId),
      ),
    );

  const checksPassed = existing?.checksPassed ?? [];
  const nextChecks =
    passed && !checksPassed.includes(check)
      ? [...checksPassed, check]
      : checksPassed;
  const masteryScore = Math.min(100, nextChecks.length * 25);
  const status = statusFor(masteryScore, nextChecks.length);
  const now = new Date();

  let row: ProgressRow | undefined;
  if (existing) {
    [row] = await db
      .update(userWordProgress)
      .set({
        checksPassed: nextChecks,
        masteryScore,
        status,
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
        checksPassed: nextChecks,
        masteryScore,
        status,
        timesReviewed: 1,
        lastReviewedAt: now,
      })
      .returning();
  }

  return toPublicWordForUser(user, found.word, found.category, row ?? null);
}

/** Set the persisted check set (replace, not merge). Used when a study session completes. */
export async function setProgress(
  user: UserRow,
  wordId: string,
  input: ProgressSetInput,
): Promise<Word> {
  const db = getDb();
  const found = await findWordWithCategory(wordId);
  if (!found || !canSee(found.word, user.id)) {
    throw new HttpError(404, "NOT_FOUND", "Word not found");
  }

  const masteryScore = Math.min(100, input.checks.length * 25);
  const status = statusFor(masteryScore, input.checks.length);
  const now = new Date();

  const [existing] = await db
    .select()
    .from(userWordProgress)
    .where(
      and(
        eq(userWordProgress.userId, user.id),
        eq(userWordProgress.wordId, wordId),
      ),
    );

  let row: ProgressRow | undefined;
  if (existing) {
    [row] = await db
      .update(userWordProgress)
      .set({
        checksPassed: input.checks,
        masteryScore,
        status,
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
        checksPassed: input.checks,
        masteryScore,
        status,
        timesReviewed: 1,
        lastReviewedAt: now,
      })
      .returning();
  }

  return toPublicWordForUser(user, found.word, found.category, row ?? null);
}

/** A locally-graded challenge result (Phase A — free, no Mistral). */
export async function recordCheck(
  user: UserRow,
  wordId: string,
  input: ProgressCheckInput,
): Promise<Word> {
  return applyCheck(user, wordId, input.check, input.passed);
}

/**
 * Phase B — the Mistral practice chat. On a passing validation the "context"
 * check is credited, which usually completes mastery.
 */
export async function practiceWordChat(
  user: UserRow,
  wordId: string,
  input: PracticeChatRequest,
): Promise<PracticeChatResponse> {
  const found = await findWordWithCategory(wordId);
  if (!found || !canSee(found.word, user.id)) {
    throw new HttpError(404, "NOT_FOUND", "Word not found");
  }

  const result = await practiceChat({
    userId: user.id,
    level: toLevel(user.englishLevel),
    term: found.word.term,
    translation: found.word.translation,
    history: input.messages,
  });

  if (result.passedValidation) {
    await applyCheck(user, wordId, "context", true);
  }

  return result;
}

/**
 * A random example sentence that uses the word being studied (Mistral). Seeds
 * the study panel's "write your own sentence" exercise with the target word.
 */
export async function practiceSentenceForWord(
  user: UserRow,
  wordId: string,
): Promise<PracticeSentence> {
  const found = await findWordWithCategory(wordId);
  if (!found || !canSee(found.word, user.id)) {
    throw new HttpError(404, "NOT_FOUND", "Word not found");
  }

  return generateWordPracticeSentence({
    userId: user.id,
    level: toLevel(user.englishLevel),
    term: found.word.term,
    translation: found.word.translation,
  });
}
