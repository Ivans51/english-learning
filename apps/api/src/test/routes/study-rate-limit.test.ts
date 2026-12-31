import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => {
  process.env.AI_RATE_LIMIT_MAX = "1";
  process.env.RATE_LIMIT_MAX = "0";
  return {
    generateStudyExercise: vi.fn(async () => ({
      id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      itemId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      type: "VOCAB",
      format: "contextual_recall",
      kind: "multiple_choice",
      prompt: "Choose.",
      stem: "A ___ is for reading.",
      options: [
        { id: "A", text: "book" },
        { id: "B", text: "table" },
      ],
      expiresAt: "2027-01-01T00:30:00.000Z",
    })),
    userId: "11111111-1111-4111-8111-111111111111",
  };
});

vi.mock("../../modules/study/study.service", () => ({
  getStudyQueue: vi.fn(),
  generateStudyExercise: state.generateStudyExercise,
  answerStudyExercise: vi.fn(),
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

describe("study exercise rate limit", () => {
  it("enforces the per-minute AI limit on POST /api/study/:itemId/exercise", async () => {
    const app = new Hono();
    app.route("/api", routes);
    const send = () =>
      app.request("/api/study/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/exercise", {
        method: "POST",
      });

    const first = await send();
    expect(first.status).toBe(200);
    expect(first.headers.get("X-RateLimit-Limit")).toBe("1");

    const limited = await send();
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({
      error: "Too many requests",
      code: "RATE_LIMITED",
    });
    expect(state.generateStudyExercise).toHaveBeenCalledTimes(1);
  });
});
