import type {
  StudyAnswerResponse,
  StudyExercisePublic,
  StudyQueueResponse,
} from "@english-learning/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  generateStudyExercise,
  getStudyQueue,
  submitStudyAnswer,
} from "./study.api";

vi.mock("@sentry/react", () => ({ captureException: vi.fn() }));

const itemId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const exerciseId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const queueResponse: StudyQueueResponse = {
  items: [],
  dueCount: 0,
  reviewedToday: 0,
  dailyLimit: 10,
  remainingToday: 10,
  reason: "NO_DUE",
};

const exercise: StudyExercisePublic = {
  id: exerciseId,
  itemId,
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

const answerResponse: StudyAnswerResponse = {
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

function jsonResponse(body: unknown, status = 200, statusText = "OK") {
  return new Response(JSON.stringify(body), {
    status,
    statusText,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getStudyQueue", () => {
  it("GETs the queue with the auth token and validates the contract", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(queueResponse));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getStudyQueue("secret-token")).resolves.toEqual(queueResponse);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/study/queue");
    expect(init.method).toBeUndefined();
    expect(new Headers(init.headers).get("Authorization")).toBe(
      "Bearer secret-token",
    );
  });

  it("rejects a queue payload with an unknown reason", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(jsonResponse({ ...queueResponse, reason: "READY" })),
    );

    await expect(getStudyQueue("token")).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });
});

describe("generateStudyExercise", () => {
  it("POSTs to the encoded item exercise path without refresh by default", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(exercise));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      generateStudyExercise("item/id", "secret-token"),
    ).resolves.toEqual(exercise);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/study/item%2Fid/exercise");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Authorization")).toBe(
      "Bearer secret-token",
    );
  });

  it("adds ?refresh=1 when regenerating an exercise", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(exercise));
    vi.stubGlobal("fetch", fetchMock);

    await generateStudyExercise(itemId, "token", { refresh: true });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`/api/study/${itemId}/exercise?refresh=1`);
    expect(init.method).toBe("POST");
  });

  it("rejects public payloads that leak answer-key fields", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          ...exercise,
          correctOptionId: "A",
          explanation: "Should stay private",
        }),
      ),
    );

    await expect(generateStudyExercise(itemId, "token")).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });
});

describe("submitStudyAnswer", () => {
  it("POSTs the answer body and validates the shared response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(answerResponse));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      submitStudyAnswer("exercise/id", "make a decision", "secret-token"),
    ).resolves.toEqual(answerResponse);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/study/exercises/exercise%2Fid/answer");
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ answer: "make a decision" }));
    expect(new Headers(init.headers).get("Authorization")).toBe(
      "Bearer secret-token",
    );
  });

  it("preserves a 409 EXERCISE_EXPIRED server error", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(
            { error: "Exercise expired", code: "EXERCISE_EXPIRED" },
            409,
            "Conflict",
          ),
        ),
    );

    await expect(
      submitStudyAnswer(exerciseId, "A", "token"),
    ).rejects.toMatchObject({
      status: 409,
      code: "EXERCISE_EXPIRED",
      message: "Exercise expired",
    });
  });
});
