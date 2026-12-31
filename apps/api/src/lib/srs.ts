import type { Rating, ReviewSnapshot } from "@english-learning/shared";

const MIN_EASE = 1.3;
const MAX_EASE = 3.0;
const DAY_MS = 24 * 60 * 60 * 1000;
const AGAIN_RETRY_MS = 10 * 60 * 1000;

export interface SrsInput {
  masteryLevel: number;
  intervalDays: number;
  easeFactor: number;
  lapseCount: number;
  /** Optional so pure callers can schedule without tracking totals. */
  timesReviewed?: number;
}

export interface SrsNextState {
  masteryLevel: number;
  intervalDays: number;
  easeFactor: number;
  lapseCount: number;
  timesReviewed: number;
  lastReviewResult: Rating;
  nextReviewAt: Date;
}

function roundEase(value: number): number {
  return Math.round(value * 100) / 100;
}

function clampEase(value: number): number {
  return Math.min(MAX_EASE, Math.max(MIN_EASE, roundEase(value)));
}

function addDays(now: Date, days: number): Date {
  return new Date(now.getTime() + days * DAY_MS);
}

function addMinutes(now: Date, minutes: number): Date {
  return new Date(now.getTime() + minutes * 60 * 1000);
}

/**
 * Pure SM-2-inspired scheduler for the clean-slate plan. Does not mutate its
 * input and uses the injected `now` for deterministic tests.
 */
export function applyReview(
  input: SrsInput,
  rating: Rating,
  now: Date = new Date(),
): SrsNextState {
  const mastery = input.masteryLevel;
  const interval = input.intervalDays;
  const ease = input.easeFactor;
  const timesReviewed = (input.timesReviewed ?? 0) + 1;

  if (rating === "again") {
    return {
      masteryLevel: Math.max(0, mastery - 1),
      intervalDays: 0,
      easeFactor: clampEase(ease - 0.2),
      lapseCount: input.lapseCount + 1,
      timesReviewed,
      lastReviewResult: "again",
      nextReviewAt: addMinutes(now, AGAIN_RETRY_MS / (60 * 1000)),
    };
  }

  if (rating === "good") {
    const nextInterval =
      mastery === 0 || interval === 0
        ? 1
        : mastery === 1
          ? 3
          : Math.max(1, Math.round(interval * ease));
    return {
      masteryLevel: Math.min(5, mastery + 1),
      intervalDays: nextInterval,
      easeFactor: ease,
      lapseCount: input.lapseCount,
      timesReviewed,
      lastReviewResult: "good",
      nextReviewAt: addDays(now, nextInterval),
    };
  }

  if (rating === "hard") {
    const nextInterval =
      mastery === 0 || interval === 0
        ? 1
        : Math.max(1, Math.round(interval * 1.2));
    return {
      masteryLevel: mastery,
      intervalDays: nextInterval,
      easeFactor: clampEase(ease - 0.15),
      lapseCount: input.lapseCount,
      timesReviewed,
      lastReviewResult: "hard",
      nextReviewAt: addDays(now, nextInterval),
    };
  }

  // easy
  const nextInterval =
    mastery === 0 || interval === 0
      ? 2
      : Math.max(1, Math.round(interval * ease * 1.3));
  return {
    masteryLevel: Math.min(5, mastery + 1),
    intervalDays: nextInterval,
    easeFactor: clampEase(ease + 0.15),
    lapseCount: input.lapseCount,
    timesReviewed,
    lastReviewResult: "easy",
    nextReviewAt: addDays(now, nextInterval),
  };
}

/** Builds the previous/new snapshot persisted with each `item_reviews` row. */
export function buildReviewSnapshot(
  previous: Pick<SrsInput, "intervalDays" | "easeFactor" | "masteryLevel">,
  next: Pick<SrsNextState, "intervalDays" | "easeFactor" | "masteryLevel">,
): ReviewSnapshot {
  return {
    previousIntervalDays: previous.intervalDays,
    newIntervalDays: next.intervalDays,
    previousEase: previous.easeFactor,
    newEase: next.easeFactor,
    previousMastery: previous.masteryLevel,
    newMastery: next.masteryLevel,
  };
}
