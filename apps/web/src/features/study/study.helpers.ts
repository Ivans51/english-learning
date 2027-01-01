import type { StudyQueueResponse } from "@english-learning/shared";
import type { QueryClient } from "@tanstack/react-query";
import {
  studyQueueQueryKey,
  vaultQueryKey,
} from "@/features/vault/hooks/useVault";
import type { ApiError } from "@/lib/api";

export type ExerciseToken =
  | { type: "text"; value: string }
  | { type: "blank" }
  | { type: "term"; value: string };

/**
 * Splits exercise text into plain text, `___` cloze blanks and `{{term}}`
 * focus markers. Returns plain tokens only — never HTML — so React escapes
 * every piece as text.
 */
export function tokenizeExerciseText(text: string): ExerciseToken[] {
  const tokens: ExerciseToken[] = [];
  const pattern = /_{3,}|\{\{\s*([^{}]+?)\s*\}\}/g;
  let lastIndex = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      tokens.push({ type: "text", value: text.slice(lastIndex, index) });
    }
    if (match[1] !== undefined) {
      tokens.push({ type: "term", value: match[1] });
    } else {
      tokens.push({ type: "blank" });
    }
    lastIndex = index + match[0].length;
  }
  if (lastIndex < text.length) {
    tokens.push({ type: "text", value: text.slice(lastIndex) });
  }
  return tokens;
}

export interface StudyQueueProgress {
  reviewedToday: number;
  dailyLimit: number;
  remainingToday: number;
  dueCount: number;
  cappedReviewed: number;
  percent: number;
}

/** Progress numbers for the queue header, clamped to valid display ranges. */
export function studyQueueProgress(
  queue: Pick<
    StudyQueueResponse,
    "reviewedToday" | "dailyLimit" | "remainingToday" | "dueCount"
  >,
): StudyQueueProgress {
  const dailyLimit = Math.max(1, queue.dailyLimit);
  const reviewedToday = Math.max(0, queue.reviewedToday);
  const cappedReviewed = Math.min(reviewedToday, dailyLimit);
  return {
    reviewedToday,
    dailyLimit: queue.dailyLimit,
    remainingToday: Math.max(0, queue.remainingToday),
    dueCount: Math.max(0, queue.dueCount),
    cappedReviewed,
    percent: Math.min(100, Math.round((cappedReviewed / dailyLimit) * 100)),
  };
}

export type StudyErrorKind =
  | "ai"
  | "no_provider"
  | "rate_limited"
  | "expired"
  | "not_found"
  | "unknown";

const AI_ERROR_CODES = new Set(["AI_FAILED", "AI_UNKNOWN"]);

/** Maps API errors to the localized UI states the Study page renders. */
export function classifyStudyError(
  error: ApiError | null | undefined,
): StudyErrorKind {
  if (!error) return "unknown";
  if (error.code === "NO_AI_PROVIDER" || error.status === 412) {
    return "no_provider";
  }
  if (error.code === "RATE_LIMITED" || error.status === 429) {
    return "rate_limited";
  }
  if (error.code === "EXERCISE_EXPIRED" || error.status === 409) {
    return "expired";
  }
  if (error.code === "NOT_FOUND" || error.status === 404) {
    return "not_found";
  }
  if (AI_ERROR_CODES.has(error.code ?? "") || error.status === 502) {
    return "ai";
  }
  return "unknown";
}

export interface StudySessionCounts {
  answered: number;
  correct: number;
  incorrect: number;
  skipped: number;
}

export function summarizeStudySession(session: StudySessionCounts) {
  return {
    ...session,
    accuracy:
      session.answered === 0
        ? 0
        : Math.round((session.correct / session.answered) * 100),
  };
}

/** Invalidate the user-scoped queue and Vault after a graded answer. */
export function invalidateStudyAfterAnswer(
  queryClient: QueryClient,
  userId: string | null | undefined,
) {
  queryClient.invalidateQueries({ queryKey: studyQueueQueryKey(userId) });
  queryClient.invalidateQueries({ queryKey: vaultQueryKey(userId) });
}
