import { describe, expect, it } from "vitest";
import { applyReview, buildReviewSnapshot } from "./srs";

const NOW = new Date("2026-12-31T12:00:00.000Z");

const base = {
  masteryLevel: 0,
  intervalDays: 0,
  easeFactor: 2.5,
  lapseCount: 0,
  timesReviewed: 0,
};

const iso = (date: Date) => date.toISOString();

describe("applyReview", () => {
  it("schedules a new item with good to one day and mastery 1", () => {
    const result = applyReview(base, "good", NOW);
    expect(result).toEqual({
      masteryLevel: 1,
      intervalDays: 1,
      easeFactor: 2.5,
      lapseCount: 0,
      timesReviewed: 1,
      lastReviewResult: "good",
      nextReviewAt: new Date("2027-01-01T12:00:00.000Z"),
    });
  });

  it("follows five consecutive goods: 1, 3, 8, 20, 50 ending at mastery 5", () => {
    let state = base;
    const intervals: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      const next = applyReview(
        {
          masteryLevel: state.masteryLevel,
          intervalDays: state.intervalDays,
          easeFactor: state.easeFactor,
          lapseCount: state.lapseCount,
          timesReviewed: state.timesReviewed,
        },
        "good",
        NOW,
      );
      intervals.push(next.intervalDays);
      state = next;
    }
    expect(intervals).toEqual([1, 3, 8, 20, 50]);
    expect(state.masteryLevel).toBe(5);
    expect(state.easeFactor).toBe(2.5);
    expect(state.timesReviewed).toBe(5);
  });

  it("handles again from a new item and from higher mastery", () => {
    expect(applyReview(base, "again", NOW)).toEqual({
      masteryLevel: 0,
      intervalDays: 0,
      easeFactor: 2.3,
      lapseCount: 1,
      timesReviewed: 1,
      lastReviewResult: "again",
      nextReviewAt: new Date("2026-12-31T12:10:00.000Z"),
    });

    const higher = applyReview(
      {
        masteryLevel: 3,
        intervalDays: 8,
        easeFactor: 2.5,
        lapseCount: 1,
        timesReviewed: 4,
      },
      "again",
      NOW,
    );
    expect(higher.masteryLevel).toBe(2);
    expect(higher.intervalDays).toBe(0);
    expect(higher.easeFactor).toBe(2.3);
    expect(higher.lapseCount).toBe(2);
    expect(higher.timesReviewed).toBe(5);
    expect(higher.nextReviewAt).toEqual(new Date("2026-12-31T12:10:00.000Z"));
  });

  it("uses an exact 10-minute retry for again", () => {
    const now = new Date("2026-12-31T12:00:00.000Z");
    const result = applyReview(base, "again", now);
    expect(iso(result.nextReviewAt)).toBe("2026-12-31T12:10:00.000Z");
    expect(result.nextReviewAt.getTime() - now.getTime()).toBe(10 * 60 * 1000);
  });

  it("clamps ease at the 1.3 floor and 3.0 ceiling", () => {
    const floor = applyReview(
      { ...base, easeFactor: 1.3, masteryLevel: 3, intervalDays: 8 },
      "again",
      NOW,
    );
    expect(floor.easeFactor).toBe(1.3);

    const hardFloor = applyReview(
      { ...base, easeFactor: 1.3, masteryLevel: 3, intervalDays: 8 },
      "hard",
      NOW,
    );
    expect(hardFloor.easeFactor).toBe(1.3);

    const ceiling = applyReview(
      { ...base, easeFactor: 3.0, masteryLevel: 5, intervalDays: 20 },
      "easy",
      NOW,
    );
    expect(ceiling.easeFactor).toBe(3.0);

    const nearCeiling = applyReview(
      { ...base, easeFactor: 2.95, masteryLevel: 5, intervalDays: 20 },
      "easy",
      NOW,
    );
    expect(nearCeiling.easeFactor).toBe(3.0);
  });

  it("caps mastery at 5", () => {
    expect(
      applyReview({ ...base, masteryLevel: 5, intervalDays: 50 }, "good", NOW)
        .masteryLevel,
    ).toBe(5);
    expect(
      applyReview({ ...base, masteryLevel: 5, intervalDays: 50 }, "easy", NOW)
        .masteryLevel,
    ).toBe(5);
  });

  it("computes hard and easy deterministically", () => {
    const hard = applyReview(
      {
        masteryLevel: 2,
        intervalDays: 8,
        easeFactor: 2.5,
        lapseCount: 0,
        timesReviewed: 2,
      },
      "hard",
      NOW,
    );
    expect(hard).toEqual({
      masteryLevel: 2,
      intervalDays: 10,
      easeFactor: 2.35,
      lapseCount: 0,
      timesReviewed: 3,
      lastReviewResult: "hard",
      nextReviewAt: new Date("2027-01-10T12:00:00.000Z"),
    });

    const easy = applyReview(
      {
        masteryLevel: 2,
        intervalDays: 8,
        easeFactor: 2.5,
        lapseCount: 0,
        timesReviewed: 2,
      },
      "easy",
      NOW,
    );
    expect(easy).toEqual({
      masteryLevel: 3,
      intervalDays: 26,
      easeFactor: 2.65,
      lapseCount: 0,
      timesReviewed: 3,
      lastReviewResult: "easy",
      nextReviewAt: new Date("2027-01-26T12:00:00.000Z"),
    });
  });

  it("uses the mastery-0 / interval-0 branches for hard and easy", () => {
    expect(applyReview(base, "hard", NOW).intervalDays).toBe(1);
    expect(applyReview(base, "easy", NOW).intervalDays).toBe(2);
    expect(
      applyReview({ ...base, masteryLevel: 0, intervalDays: 5 }, "hard", NOW)
        .intervalDays,
    ).toBe(1);
    expect(
      applyReview({ ...base, masteryLevel: 3, intervalDays: 0 }, "good", NOW)
        .intervalDays,
    ).toBe(1);
  });

  it("does not mutate the input", () => {
    const input = {
      masteryLevel: 2,
      intervalDays: 8,
      easeFactor: 2.5,
      lapseCount: 1,
      timesReviewed: 3,
    };
    const snapshot = { ...input };
    applyReview(input, "again", NOW);
    applyReview(input, "hard", NOW);
    applyReview(input, "good", NOW);
    applyReview(input, "easy", NOW);
    expect(input).toEqual(snapshot);
  });
});

describe("buildReviewSnapshot", () => {
  it("builds previous/new interval, ease and mastery fields", () => {
    const previous = {
      masteryLevel: 2,
      intervalDays: 3,
      easeFactor: 2.5,
    };
    const next = applyReview(
      { ...base, ...previous, lapseCount: 0 },
      "good",
      NOW,
    );
    expect(buildReviewSnapshot(previous, next)).toEqual({
      previousIntervalDays: 3,
      newIntervalDays: 8,
      previousEase: 2.5,
      newEase: 2.5,
      previousMastery: 2,
      newMastery: 3,
    });
  });
});
