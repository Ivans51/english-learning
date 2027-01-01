import type { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import type { ApiError } from "@/lib/api";
import {
  classifyStudyError,
  invalidateStudyAfterAnswer,
  studyQueueProgress,
  summarizeStudySession,
  tokenizeExerciseText,
} from "./study.helpers";

describe("tokenizeExerciseText", () => {
  it("splits plain text, cloze blanks and focus terms", () => {
    expect(
      tokenizeExerciseText("We need to ___ before the {{deadline}}."),
    ).toEqual([
      { type: "text", value: "We need to " },
      { type: "blank" },
      { type: "text", value: " before the " },
      { type: "term", value: "deadline" },
      { type: "text", value: "." },
    ]);
  });

  it("trims term markers and keeps markup-like text as plain text", () => {
    expect(
      tokenizeExerciseText("<b>{{ term }}</b> ___ <script>x</script>"),
    ).toEqual([
      { type: "text", value: "<b>" },
      { type: "term", value: "term" },
      { type: "text", value: "</b> " },
      { type: "blank" },
      { type: "text", value: " <script>x</script>" },
    ]);
  });

  it("handles text without markers and empty strings", () => {
    expect(tokenizeExerciseText("Plain sentence.")).toEqual([
      { type: "text", value: "Plain sentence." },
    ]);
    expect(tokenizeExerciseText("")).toEqual([]);
  });
});

describe("studyQueueProgress", () => {
  it("computes clamped progress for the queue header", () => {
    expect(
      studyQueueProgress({
        reviewedToday: 3,
        dailyLimit: 10,
        remainingToday: 7,
        dueCount: 12,
      }),
    ).toEqual({
      reviewedToday: 3,
      dailyLimit: 10,
      remainingToday: 7,
      dueCount: 12,
      cappedReviewed: 3,
      percent: 30,
    });
  });

  it("caps reviewed count and percent at the daily limit", () => {
    const progress = studyQueueProgress({
      reviewedToday: 14,
      dailyLimit: 10,
      remainingToday: 0,
      dueCount: 4,
    });
    expect(progress.cappedReviewed).toBe(10);
    expect(progress.percent).toBe(100);
    expect(progress.remainingToday).toBe(0);
  });

  it("never divides by zero or returns negative values", () => {
    const progress = studyQueueProgress({
      reviewedToday: -2,
      dailyLimit: 0,
      remainingToday: -5,
      dueCount: -1,
    });
    expect(progress).toEqual({
      reviewedToday: 0,
      dailyLimit: 0,
      remainingToday: 0,
      dueCount: 0,
      cappedReviewed: 0,
      percent: 0,
    });
  });
});

describe("classifyStudyError", () => {
  const apiError = (status: number, code?: string): ApiError => {
    const error = new Error("failed") as ApiError;
    error.status = status;
    error.code = code;
    return error;
  };

  it("maps missing-provider, AI, rate limit, expiry and not-found failures", () => {
    expect(classifyStudyError(apiError(412, "NO_AI_PROVIDER"))).toBe(
      "no_provider",
    );
    expect(classifyStudyError(apiError(502, "AI_FAILED"))).toBe("ai");
    expect(classifyStudyError(apiError(429, "RATE_LIMITED"))).toBe(
      "rate_limited",
    );
    expect(classifyStudyError(apiError(409, "EXERCISE_EXPIRED"))).toBe(
      "expired",
    );
    expect(classifyStudyError(apiError(404, "NOT_FOUND"))).toBe("not_found");
  });

  it("falls back to unknown when no error is provided", () => {
    expect(classifyStudyError(null)).toBe("unknown");
    expect(classifyStudyError(apiError(500, "INTERNAL_ERROR"))).toBe("unknown");
  });
});

describe("summarizeStudySession", () => {
  it("computes rounded accuracy and handles empty sessions", () => {
    expect(
      summarizeStudySession({
        answered: 3,
        correct: 2,
        incorrect: 1,
        skipped: 1,
      }),
    ).toEqual({
      answered: 3,
      correct: 2,
      incorrect: 1,
      skipped: 1,
      accuracy: 67,
    });
    expect(
      summarizeStudySession({
        answered: 0,
        correct: 0,
        incorrect: 0,
        skipped: 2,
      }).accuracy,
    ).toBe(0);
  });
});

describe("invalidateStudyAfterAnswer", () => {
  it("invalidates only the user-scoped study queue and vault keys", () => {
    const invalidateQueries = vi.fn();
    const queryClient = { invalidateQueries } as unknown as QueryClient;

    invalidateStudyAfterAnswer(queryClient, "user-123");

    expect(invalidateQueries).toHaveBeenCalledTimes(2);
    expect(invalidateQueries).toHaveBeenNthCalledWith(1, {
      queryKey: ["study", "queue", "user-123"],
    });
    expect(invalidateQueries).toHaveBeenNthCalledWith(2, {
      queryKey: ["vault", "user-123"],
    });
  });

  it("keeps signed-out invalidation scoped to a null user", () => {
    const invalidateQueries = vi.fn();
    const queryClient = { invalidateQueries } as unknown as QueryClient;

    invalidateStudyAfterAnswer(queryClient, null);

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["study", "queue", null],
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["vault", null],
    });
  });
});
