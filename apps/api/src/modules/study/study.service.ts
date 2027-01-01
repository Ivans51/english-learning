import {
  type LearningItem,
  type LinguisticType,
  normalizeShortAnswer,
  normalizeTerm,
  type Rating,
  ratingSchema,
  type SrsState,
  STUDY_TYPE_FORMAT_MAP,
  type StudyExercisePublic,
  type StudyExerciseResult,
  type StudyQueueResponse,
  studyAnswerResponseSchema,
  studyExerciseAnswerKeySchema,
  studyExerciseModelOutputSchemaFor,
  studyExercisePromptSchema,
  studyExercisePublicSchema,
  studyExerciseResultSchema,
} from "@english-learning/shared";
import { and, asc, eq, isNull, lte, sql } from "drizzle-orm";
import { getDb } from "../../db";
import { learningItems } from "../../db/schema";
import { completeJson } from "../../lib/ai";
import { HttpError } from "../../lib/errors";
import { applyReview, buildReviewSnapshot } from "../../lib/srs";
import { generateWithUsage, requireActiveProvider } from "../ai/ai.usage";
import {
  fetchContextsByItemIds,
  type LearningItemRow,
  serializeItem,
} from "../learning-items/learning-items.service";
import { buildStudyExercisePrompt } from "./study.prompt";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EXERCISE_TTL_MINUTES = 30;
const STUDY_EXERCISE_TEMPERATURE = 0.2;

function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function itemNotFound(): HttpError {
  return new HttpError(404, "NOT_FOUND", "Learning item not found");
}

function exerciseNotFound(): HttpError {
  return new HttpError(404, "NOT_FOUND", "Exercise not found");
}

function exerciseExpired(): HttpError {
  return new HttpError(
    409,
    "EXERCISE_EXPIRED",
    "Exercise expired or was superseded",
  );
}

/**
 * Neon HTTP `execute` resolves to a result object with `.rows`; the pg-proxy
 * test driver resolves to the rows array directly. Accept both.
 */
function extractRows(result: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(result)) {
    return result as Array<Record<string, unknown>>;
  }
  if (
    result &&
    typeof result === "object" &&
    Array.isArray((result as { rows?: unknown }).rows)
  ) {
    return (result as { rows: Array<Record<string, unknown>> }).rows;
  }
  return [];
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return new Date(String(value)).toISOString();
}

interface StudyStats {
  dailyLimit: number;
  reviewedToday: number;
  dueCount: number;
}

/**
 * One query for the three queue counters. `reviewedToday` uses the UTC day
 * boundary, matching `item_reviews.reviewed_at` (timestamptz).
 */
async function fetchStudyStats(userId: string): Promise<StudyStats> {
  const result = await getDb().execute(sql`
    SELECT
      u.daily_review_limit AS "dailyLimit",
      (
        SELECT COUNT(*)::int
        FROM item_reviews ir
        WHERE ir.user_id = u.id
          AND ir.reviewed_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
      ) AS "reviewedToday",
      (
        SELECT COUNT(*)::int
        FROM learning_items li
        WHERE li.user_id = u.id
          AND li.archived_at IS NULL
          AND li.next_review_at <= now()
      ) AS "dueCount"
    FROM users u
    WHERE u.id = ${userId}
  `);
  const row = extractRows(result)[0];
  return {
    dailyLimit: Number(row?.dailyLimit ?? 10),
    reviewedToday: Number(row?.reviewedToday ?? 0),
    dueCount: Number(row?.dueCount ?? 0),
  };
}

/** GET /api/study/queue — due items capped by the remaining daily limit. */
export async function getStudyQueue(
  userId: string,
): Promise<StudyQueueResponse> {
  const stats = await fetchStudyStats(userId);
  const remainingToday = Math.max(0, stats.dailyLimit - stats.reviewedToday);

  let items: LearningItem[] = [];
  if (stats.dueCount > 0 && remainingToday > 0) {
    const db = getDb();
    const rows = await db
      .select()
      .from(learningItems)
      .where(
        and(
          eq(learningItems.userId, userId),
          isNull(learningItems.archivedAt),
          lte(learningItems.nextReviewAt, sql`now()`),
        ),
      )
      .orderBy(asc(learningItems.nextReviewAt), asc(learningItems.id))
      .limit(remainingToday);
    const contextsByItem = await fetchContextsByItemIds(
      userId,
      rows.map((row) => row.id),
    );
    items = rows.map((row) =>
      serializeItem(row, contextsByItem.get(row.id) ?? []),
    );
  }

  const reason =
    stats.dueCount === 0
      ? "NO_DUE"
      : remainingToday === 0
        ? "DAILY_LIMIT_REACHED"
        : null;

  return {
    items,
    dueCount: stats.dueCount,
    reviewedToday: stats.reviewedToday,
    dailyLimit: stats.dailyLimit,
    remainingToday,
    reason,
  };
}

interface StoredExerciseRow {
  id: string;
  userId: string;
  itemId: string;
  status: string;
  kind: "cloze" | "multiple_choice" | "short_answer";
  format: string;
  prompt: unknown;
  answerKey: unknown;
  result: unknown;
  expiresAt: string | Date;
  isCorrect: boolean | null;
  rating: string | null;
}

function mapExerciseRow(row: Record<string, unknown>): StoredExerciseRow {
  return {
    id: String(row.id),
    userId: String(row.userId),
    itemId: String(row.itemId),
    status: String(row.status),
    kind: row.kind as StoredExerciseRow["kind"],
    format: String(row.format),
    prompt: row.prompt,
    answerKey: row.answerKey,
    result: row.result ?? null,
    expiresAt: row.expiresAt as string | Date,
    isCorrect:
      typeof row.isCorrect === "boolean"
        ? row.isCorrect
        : row.isCorrect === null || row.isCorrect === undefined
          ? null
          : Boolean(row.isCorrect),
    rating: typeof row.rating === "string" ? row.rating : null,
  };
}

async function fetchExerciseRow(
  userId: string,
  exerciseId: string,
): Promise<StoredExerciseRow | null> {
  const result = await getDb().execute(sql`
    SELECT
      id,
      user_id AS "userId",
      item_id AS "itemId",
      status,
      kind,
      format,
      prompt,
      answer_key AS "answerKey",
      result,
      expires_at AS "expiresAt",
      is_correct AS "isCorrect",
      rating
    FROM study_exercises
    WHERE id = ${exerciseId} AND user_id = ${userId}
    LIMIT 1
  `);
  const row = extractRows(result)[0];
  return row ? mapExerciseRow(row) : null;
}

async function fetchItemRow(
  userId: string,
  itemId: string,
  options: { activeOnly?: boolean } = {},
): Promise<LearningItemRow | null> {
  if (!isUuid(itemId)) return null;
  const filters = [
    eq(learningItems.id, itemId),
    eq(learningItems.userId, userId),
  ];
  if (options.activeOnly) filters.push(isNull(learningItems.archivedAt));
  const [item] = await getDb()
    .select()
    .from(learningItems)
    .where(and(...filters))
    .limit(1);
  return item ?? null;
}

function buildPublicExercise(
  row: Pick<
    StoredExerciseRow,
    "id" | "itemId" | "kind" | "format" | "prompt" | "expiresAt"
  >,
  type: LinguisticType,
): StudyExercisePublic {
  const prompt = studyExercisePromptSchema.parse(row.prompt);
  return studyExercisePublicSchema.parse({
    id: row.id,
    itemId: row.itemId,
    type,
    format: row.format,
    kind: row.kind,
    prompt: prompt.prompt,
    stem: prompt.stem,
    ...(prompt.options ? { options: prompt.options } : {}),
    expiresAt: toIso(row.expiresAt),
  });
}

/**
 * POST /api/study/:itemId/exercise — reuse a valid pending exercise, or ask
 * the AI for one JSON-mode exercise (plus at most one repair retry). Public
 * prompt and private answer key are stored separately; usage is logged once on
 * success under `study_exercise`.
 */
export async function generateStudyExercise(
  userId: string,
  itemId: string,
  options: { refresh?: boolean } = {},
): Promise<StudyExercisePublic> {
  if (!isUuid(itemId)) throw itemNotFound();
  const item = await fetchItemRow(userId, itemId, { activeOnly: true });
  if (!item) throw itemNotFound();

  const provider = await requireActiveProvider(userId);
  const db = getDb();

  // Stale pending rows would collide with the one-pending-per-item index.
  await db.execute(sql`
    UPDATE study_exercises
    SET status = 'expired'
    WHERE user_id = ${userId}
      AND item_id = ${itemId}
      AND status = 'pending'
      AND expires_at <= now()
  `);

  if (!options.refresh) {
    const pendingResult = await db.execute(sql`
      SELECT
        id,
        item_id AS "itemId",
        kind,
        format,
        prompt,
        expires_at AS "expiresAt"
      FROM study_exercises
      WHERE user_id = ${userId}
        AND item_id = ${itemId}
        AND status = 'pending'
        AND expires_at > now()
      LIMIT 1
    `);
    const pendingRow = extractRows(pendingResult)[0];
    if (pendingRow) {
      return buildPublicExercise(
        mapExerciseRow({
          ...pendingRow,
          userId,
          status: "pending",
          answerKey: null,
          result: null,
          isCorrect: null,
          rating: null,
        }),
        item.type as LinguisticType,
      );
    }
  } else {
    await db.execute(sql`
      UPDATE study_exercises
      SET status = 'superseded'
      WHERE user_id = ${userId}
        AND item_id = ${itemId}
        AND status = 'pending'
    `);
  }

  const type = item.type as LinguisticType;
  const { format, kinds } = STUDY_TYPE_FORMAT_MAP[type];
  const contextsByItem = await fetchContextsByItemIds(userId, [item.id]);
  const primaryContext = contextsByItem.get(item.id)?.[0] ?? null;
  const { system, user } = buildStudyExercisePrompt(
    {
      term: item.term,
      translation: item.translation,
      type,
      metadata: (item.metadata ?? {}) as Record<string, unknown>,
      context: primaryContext
        ? {
            sentence: primaryContext.sentence,
            translation: primaryContext.translation,
            targetSurface: primaryContext.targetSurface,
          }
        : null,
    },
    kinds,
  );

  const data = await generateWithUsage({
    userId,
    action: "study_exercise",
    provider,
    run: async () => {
      const completion = await completeJson({
        system,
        user,
        schema: studyExerciseModelOutputSchemaFor(type),
        provider,
        temperature: STUDY_EXERCISE_TEMPERATURE,
        maxRepairAttempts: 1,
      });
      return { data: completion.data, tokens: completion.tokens };
    },
  });

  const publicPrompt =
    data.kind === "short_answer"
      ? { prompt: data.prompt, stem: data.stem }
      : {
          prompt: data.prompt,
          stem: data.stem,
          options: data.options,
        };
  const prompt = studyExercisePromptSchema.parse(publicPrompt);
  const answerKey =
    data.kind === "short_answer"
      ? studyExerciseAnswerKeySchema.parse({
          acceptedAnswers: data.acceptedAnswers,
          explanation: data.explanation,
        })
      : studyExerciseAnswerKeySchema.parse({
          correctOptionId: data.correctOptionId,
          explanation: data.explanation,
        });

  const inserted = await db.execute(sql`
    INSERT INTO study_exercises (
      user_id, item_id, kind, format, prompt, answer_key, expires_at
    )
    VALUES (
      ${userId}, ${itemId}, ${data.kind}, ${format},
      ${JSON.stringify(prompt)}::jsonb, ${JSON.stringify(answerKey)}::jsonb,
      now() + interval '${sql.raw(String(EXERCISE_TTL_MINUTES))} minutes'
    )
    RETURNING id, expires_at AS "expiresAt"
  `);
  const insertedRow = extractRows(inserted)[0];
  if (!insertedRow || typeof insertedRow.id !== "string") {
    throw new HttpError(500, "INTERNAL", "Could not save study exercise");
  }

  return buildPublicExercise(
    {
      id: insertedRow.id,
      itemId,
      kind: data.kind,
      format,
      prompt,
      expiresAt: insertedRow.expiresAt as string | Date,
    },
    type,
  );
}

function asRating(value: unknown): Rating | null {
  const parsed = ratingSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function correctAnswerText(
  answerKey: ReturnType<typeof studyExerciseAnswerKeySchema.parse>,
  prompt: ReturnType<typeof studyExercisePromptSchema.parse>,
): string {
  if ("correctOptionId" in answerKey) {
    const option = prompt.options?.find(
      (candidate) => candidate.id === answerKey.correctOptionId,
    );
    return option?.text ?? answerKey.correctOptionId;
  }
  return answerKey.acceptedAnswers[0] ?? "";
}

function srsFromItem(item: LearningItemRow): SrsState {
  return {
    masteryLevel: item.masteryLevel,
    intervalDays: item.intervalDays,
    easeFactor: item.easeFactor,
    nextReviewAt: item.nextReviewAt.toISOString(),
    lapseCount: item.lapseCount,
    timesReviewed: item.timesReviewed,
    lastReviewResult: asRating(item.lastReviewResult),
  };
}

function currentRating(
  result: StudyExerciseResult | null,
  exercise: StoredExerciseRow,
  item: LearningItemRow,
): Rating {
  return (
    result?.rating ??
    asRating(exercise.rating) ??
    asRating(item.lastReviewResult) ??
    "good"
  );
}

function replayAnswer(
  exercise: StoredExerciseRow,
  item: LearningItemRow,
): {
  correct: boolean;
  correctAnswer: string;
  explanation: string;
  rating: Rating;
  srs: SrsState;
} {
  const parsedResult = studyExerciseResultSchema.safeParse(exercise.result);
  const stored = parsedResult.success ? parsedResult.data : null;
  const prompt = studyExercisePromptSchema.parse(exercise.prompt);
  const answerKey = studyExerciseAnswerKeySchema.parse(exercise.answerKey);
  return {
    correct: stored?.correct ?? Boolean(exercise.isCorrect),
    correctAnswer:
      stored?.correctAnswer ?? correctAnswerText(answerKey, prompt),
    explanation: stored?.explanation ?? answerKey.explanation,
    rating: currentRating(stored, exercise, item),
    srs: stored?.srs ?? srsFromItem(item),
  };
}

/**
 * Grades an exercise deterministically: option id for choice exercises;
 * normalized string (case/whitespace/apostrophes/trailing punctuation) against
 * accepted answers and the item term for short answers.
 */
function gradeExercise(
  exercise: StoredExerciseRow,
  prompt: ReturnType<typeof studyExercisePromptSchema.parse>,
  answerKey: ReturnType<typeof studyExerciseAnswerKeySchema.parse>,
  item: LearningItemRow,
  answer: string,
): {
  correct: boolean;
  correctAnswer: string;
  explanation: string;
  rating: Rating;
} {
  if (exercise.kind === "cloze" || exercise.kind === "multiple_choice") {
    if (!("correctOptionId" in answerKey)) {
      throw new HttpError(500, "INTERNAL", "Exercise answer key is invalid");
    }
    const correct =
      answer.trim().toUpperCase() === answerKey.correctOptionId.toUpperCase();
    return {
      correct,
      correctAnswer: correctAnswerText(answerKey, prompt),
      explanation: answerKey.explanation,
      rating: correct ? "good" : "again",
    };
  }

  if (!("acceptedAnswers" in answerKey)) {
    throw new HttpError(500, "INTERNAL", "Exercise answer key is invalid");
  }
  const normalizedAnswer = normalizeShortAnswer(answer);
  const accepted = new Set(
    answerKey.acceptedAnswers.map((candidate) =>
      normalizeShortAnswer(candidate),
    ),
  );
  accepted.add(normalizeShortAnswer(item.term));
  accepted.add(normalizeTerm(item.term));
  accepted.add(normalizeShortAnswer(item.normalizedTerm));
  const correct = accepted.has(normalizedAnswer);
  return {
    correct,
    correctAnswer: answerKey.acceptedAnswers[0] ?? item.term,
    explanation: answerKey.explanation,
    rating: correct ? "good" : "again",
  };
}

/** POST /api/study/exercises/:exerciseId/answer — deterministic grading + SRS. */
export async function answerStudyExercise(
  userId: string,
  exerciseId: string,
  answer: string,
): Promise<Awaited<ReturnType<typeof buildAnswerResponse>>> {
  if (!isUuid(exerciseId)) throw exerciseNotFound();
  const exercise = await fetchExerciseRow(userId, exerciseId);
  if (!exercise) throw exerciseNotFound();
  const item = await fetchItemRow(userId, exercise.itemId);
  if (!item) throw itemNotFound();

  if (exercise.status === "answered") {
    return buildAnswerResponse(userId, replayAnswer(exercise, item));
  }
  if (exercise.status !== "pending") throw exerciseExpired();

  const prompt = studyExercisePromptSchema.parse(exercise.prompt);
  const answerKey = studyExerciseAnswerKeySchema.parse(exercise.answerKey);
  const graded = gradeExercise(exercise, prompt, answerKey, item, answer);
  const now = new Date();
  const next = applyReview(
    {
      masteryLevel: item.masteryLevel,
      intervalDays: item.intervalDays,
      easeFactor: item.easeFactor,
      lapseCount: item.lapseCount,
      timesReviewed: item.timesReviewed,
    },
    graded.rating,
    now,
  );
  const snapshot = buildReviewSnapshot(item, next);
  const srs: SrsState = {
    masteryLevel: next.masteryLevel,
    intervalDays: next.intervalDays,
    easeFactor: next.easeFactor,
    nextReviewAt: next.nextReviewAt.toISOString(),
    lapseCount: next.lapseCount,
    timesReviewed: next.timesReviewed,
    lastReviewResult: graded.rating,
  };
  const storedResult = studyExerciseResultSchema.parse({
    correct: graded.correct,
    correctAnswer: graded.correctAnswer,
    explanation: graded.explanation,
    rating: graded.rating,
    srs,
  });

  // One statement: transition the pending/unexpired exercise, update the SRS
  // columns and append the review row — all only if the exercise transitioned.
  const transitioned = await getDb().execute(sql`
    WITH transitioned AS (
      UPDATE study_exercises
      SET
        status = 'answered',
        answered_at = now(),
        is_correct = ${graded.correct},
        rating = ${graded.rating},
        result = ${JSON.stringify(storedResult)}::jsonb
      WHERE id = ${exerciseId}
        AND user_id = ${userId}
        AND status = 'pending'
        AND expires_at > now()
      RETURNING id, item_id, kind
    ),
    updated_item AS (
      UPDATE learning_items
      SET
        mastery_level = ${next.masteryLevel},
        interval_days = ${next.intervalDays},
        ease_factor = ${next.easeFactor},
        next_review_at = ${next.nextReviewAt.toISOString()}::timestamptz,
        lapse_count = ${next.lapseCount},
        times_reviewed = ${next.timesReviewed},
        last_review_result = ${graded.rating},
        updated_at = now()
      WHERE id = ${item.id}
        AND user_id = ${userId}
        AND EXISTS (SELECT 1 FROM transitioned)
      RETURNING id
    )
    INSERT INTO item_reviews (
      user_id, item_id, exercise_id, rating, is_correct, exercise_kind,
      previous_interval_days, new_interval_days, previous_ease, new_ease,
      previous_mastery, new_mastery
    )
    SELECT
      ${userId}, ${item.id}, transitioned.id, ${graded.rating},
      ${graded.correct}, transitioned.kind,
      ${snapshot.previousIntervalDays}, ${snapshot.newIntervalDays},
      ${snapshot.previousEase}, ${snapshot.newEase},
      ${snapshot.previousMastery}, ${snapshot.newMastery}
    FROM transitioned
    RETURNING id
  `);

  if (extractRows(transitioned).length === 0) {
    const current = await fetchExerciseRow(userId, exerciseId);
    if (!current) throw exerciseNotFound();
    if (current.status === "answered") {
      const freshItem = (await fetchItemRow(userId, current.itemId)) ?? item;
      return buildAnswerResponse(userId, replayAnswer(current, freshItem));
    }
    throw exerciseExpired();
  }

  return buildAnswerResponse(userId, { ...graded, srs });
}

async function buildAnswerResponse(
  userId: string,
  payload: {
    correct: boolean;
    correctAnswer: string;
    explanation: string;
    rating: Rating;
    srs: SrsState;
  },
) {
  const stats = await fetchStudyStats(userId);
  return studyAnswerResponseSchema.parse({
    correct: payload.correct,
    correctAnswer: payload.correctAnswer,
    explanation: payload.explanation,
    rating: payload.rating,
    srs: payload.srs,
    reviewedToday: stats.reviewedToday,
    dailyLimit: stats.dailyLimit,
    dueCount: stats.dueCount,
  });
}
