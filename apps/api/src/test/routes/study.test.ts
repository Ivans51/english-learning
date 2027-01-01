import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../../lib/errors";

const state = vi.hoisted(() => {
  process.env.AI_RATE_LIMIT_MAX = "100";
  process.env.RATE_LIMIT_MAX = "0";
  return {
    getStudyQueue: vi.fn(),
    generateStudyExercise: vi.fn(),
    answerStudyExercise: vi.fn(),
    userId: "11111111-1111-4111-8111-111111111111",
  };
});

vi.mock("../../modules/study/study.service", () => ({
  getStudyQueue: state.getStudyQueue,
  generateStudyExercise: state.generateStudyExercise,
  answerStudyExercise: state.answerStudyExercise,
}));

vi.mock("../../middlewares/auth.middleware", () => ({
  withUser: async (
    c: { set: (key: string, value: unknown) => void },
    next: () => Promise<void>,
  ) => {
    c.set("user", { id: state.userId });
    c.set("clerkUserId", "clerk_test");
    await next();
  },
}));

import { routes } from "../../modules/study/study.routes";

const ITEM_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const EXERCISE_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const queueResponse = {
  items: [],
  dueCount: 0,
  reviewedToday: 0,
  dailyLimit: 10,
  remainingToday: 10,
  reason: "NO_DUE",
};

const publicExercise = {
  id: EXERCISE_ID,
  itemId: ITEM_ID,
  type: "COLLOCATION",
  format: "collocation_cloze",
  kind: "cloze",
  prompt: "Choose the best collocation.",
  stem: "We need to ___ soon.",
  options: [
    { id: "A", text: "make a decision" },
    { id: "B", text: "do a decision" },
  ],
  expiresAt: "2027-01-01T00:30:00.000Z",
};

const answerResponse = {
  correct: true,
  correctAnswer: "make a decision",
  explanation: "Se dice make a decision.",
  rating: "good",
  srs: {
    masteryLevel: 1,
    intervalDays: 1,
    easeFactor: 2.5,
    nextReviewAt: "2027-01-01T12:00:00.000Z",
    lapseCount: 0,
    timesReviewed: 1,
    lastReviewResult: "good",
  },
  reviewedToday: 1,
  dailyLimit: 10,
  dueCount: 0,
};

function createApp() {
  const app = new Hono();
  app.onError((err, c) => {
    if (err instanceof HttpError) {
      return c.json(
        { error: err.message, code: err.code },
        err.status as 400 | 404 | 409 | 412 | 502,
      );
    }
    return c.json(
      { error: "Internal server error", code: "INTERNAL_ERROR" },
      500,
    );
  });
  app.route("/api", routes);
  return app;
}

beforeEach(() => {
  state.getStudyQueue.mockReset();
  state.generateStudyExercise.mockReset();
  state.answerStudyExercise.mockReset();
  state.userId = "11111111-1111-4111-8111-111111111111";
});

describe("study routes", () => {
  it("GET /api/study/queue returns the signed-in user's queue", async () => {
    state.getStudyQueue.mockResolvedValueOnce(queueResponse);
    const res = await createApp().request("/api/study/queue");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(queueResponse);
    expect(state.getStudyQueue).toHaveBeenCalledWith(state.userId);
  });

  it("POST /api/study/:itemId/exercise passes refresh=1 and defaults to false", async () => {
    state.generateStudyExercise.mockResolvedValue(publicExercise);
    const app = createApp();

    const first = await app.request(`/api/study/${ITEM_ID}/exercise`, {
      method: "POST",
    });
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual(publicExercise);
    expect(state.generateStudyExercise).toHaveBeenLastCalledWith(
      state.userId,
      ITEM_ID,
      { refresh: false },
    );

    const refreshed = await app.request(
      `/api/study/${ITEM_ID}/exercise?refresh=1`,
      { method: "POST" },
    );
    expect(refreshed.status).toBe(200);
    expect(state.generateStudyExercise).toHaveBeenLastCalledWith(
      state.userId,
      ITEM_ID,
      { refresh: true },
    );
  });

  it("POST /api/study/:itemId/exercise maps 412 NO_AI_PROVIDER", async () => {
    const app = createApp();
    state.generateStudyExercise.mockRejectedValueOnce(
      new HttpError(412, "NO_AI_PROVIDER", "No active AI provider configured"),
    );
    const res = await app.request(`/api/study/${ITEM_ID}/exercise`, {
      method: "POST",
    });
    expect(res.status).toBe(412);
    expect(await res.json()).toEqual({
      error: "No active AI provider configured",
      code: "NO_AI_PROVIDER",
    });
  });

  it("POST /api/study/:itemId/exercise maps clean 404 and 502 errors", async () => {
    const app = createApp();
    state.generateStudyExercise.mockRejectedValueOnce(
      new HttpError(404, "NOT_FOUND", "Learning item not found"),
    );
    const missing = await app.request(`/api/study/${ITEM_ID}/exercise`, {
      method: "POST",
    });
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({
      error: "Learning item not found",
      code: "NOT_FOUND",
    });

    state.generateStudyExercise.mockRejectedValueOnce(
      new HttpError(502, "AI_FAILED", "AI exercise generation failed"),
    );
    const failed = await app.request(`/api/study/${ITEM_ID}/exercise`, {
      method: "POST",
    });
    expect(failed.status).toBe(502);
    expect(await failed.json()).toEqual({
      error: "AI exercise generation failed",
      code: "AI_FAILED",
    });
  });

  it("POST /api/study/exercises/:exerciseId/answer validates the answer body", async () => {
    const app = createApp();
    for (const body of [
      {},
      { answer: "" },
      { answer: "   " },
      { answer: "A", extra: true },
    ]) {
      const res = await app.request(
        `/api/study/exercises/${EXERCISE_ID}/answer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: "Invalid request",
        code: "VALIDATION_ERROR",
      });
    }
    expect(state.answerStudyExercise).not.toHaveBeenCalled();
  });

  it("POST /api/study/exercises/:exerciseId/answer grades and returns the shared response", async () => {
    state.answerStudyExercise.mockResolvedValueOnce(answerResponse);
    const res = await createApp().request(
      `/api/study/exercises/${EXERCISE_ID}/answer`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer: "  make a decision  " }),
      },
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(answerResponse);
    expect(state.answerStudyExercise).toHaveBeenCalledWith(
      state.userId,
      EXERCISE_ID,
      "make a decision",
    );
  });

  it("maps 409 EXERCISE_EXPIRED and 404 errors from answer grading", async () => {
    const app = createApp();
    state.answerStudyExercise.mockRejectedValueOnce(
      new HttpError(409, "EXERCISE_EXPIRED", "Exercise expired"),
    );
    const expired = await app.request(
      `/api/study/exercises/${EXERCISE_ID}/answer`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer: "A" }),
      },
    );
    expect(expired.status).toBe(409);
    expect(await expired.json()).toEqual({
      error: "Exercise expired",
      code: "EXERCISE_EXPIRED",
    });

    state.answerStudyExercise.mockRejectedValueOnce(
      new HttpError(404, "NOT_FOUND", "Exercise not found"),
    );
    const missing = await app.request(
      `/api/study/exercises/${EXERCISE_ID}/answer`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer: "A" }),
      },
    );
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({
      error: "Exercise not found",
      code: "NOT_FOUND",
    });
  });
});
