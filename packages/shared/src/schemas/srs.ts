import { z } from "zod";

/** Review grades supported by the SRS scheduler. */
export const ratingSchema = z.enum(["again", "hard", "good", "easy"]);

export type Rating = z.infer<typeof ratingSchema>;

const datetimeString = z.iso.datetime({ offset: true });

/** Full persisted SRS state for one learning item. */
export const srsStateSchema = z.object({
  masteryLevel: z.number().int().min(0).max(5),
  intervalDays: z.number().int().min(0),
  easeFactor: z.number().min(1.3).max(3.0),
  nextReviewAt: datetimeString,
  lapseCount: z.number().int().min(0),
  timesReviewed: z.number().int().min(0),
  lastReviewResult: ratingSchema.nullable(),
});

export type SrsState = z.infer<typeof srsStateSchema>;

/** Previous/new snapshot persisted on every `item_reviews` row. */
export const reviewSnapshotSchema = z.object({
  previousIntervalDays: z.number().int().min(0),
  newIntervalDays: z.number().int().min(0),
  previousEase: z.number().min(1.3).max(3.0),
  newEase: z.number().min(1.3).max(3.0),
  previousMastery: z.number().int().min(0).max(5),
  newMastery: z.number().int().min(0).max(5),
});

export type ReviewSnapshot = z.infer<typeof reviewSnapshotSchema>;
