import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../../lib/errors";

const state = vi.hoisted(() => {
  process.env.AI_RATE_LIMIT_MAX = "100";
  process.env.RATE_LIMIT_MAX = "0";
  return {
    discoverCards: vi.fn(),
    userId: "11111111-1111-4111-8111-111111111111",
  };
});

vi.mock("../../modules/discovery/discovery.service", () => ({
  discoverCards: state.discoverCards,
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

import { routes } from "../../modules/discovery/discovery.routes";

const validResponse = {
  type: "VOCAB",
  topic: "food",
  cards: Array.from({ length: 5 }, (_, index) => ({
    id: `00000000-0000-4000-8000-00000000000${index}`,
    type: "VOCAB",
    term: `term ${index}`,
    translation: `término ${index}`,
    context: {
      sentence: `This is term ${index}.`,
      translation: null,
      targetSurface: `term ${index}`,
    },
    metadata: { partOfSpeech: "noun" },
  })),
};

function createApp() {
  const app = new Hono();
  app.onError((err, c) => {
    if (err instanceof HttpError) {
      return c.json(
        { error: err.message, code: err.code },
        err.status as 400 | 412 | 502,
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
  state.discoverCards.mockReset();
  state.userId = "11111111-1111-4111-8111-111111111111";
});

describe("discovery routes", () => {
  it.each([
    {},
    { type: "VOCAB" },
    { type: "NOPE", topic: "food" },
    { type: "VOCAB", topic: "" },
    { type: "VOCAB", topic: "   " },
    { type: "VOCAB", topic: "x".repeat(81) },
    { type: "VOCAB", topic: "food", excludeTerms: ["   "] },
    { type: "VOCAB", topic: "food", excludeTerms: ["x".repeat(121)] },
    {
      type: "VOCAB",
      topic: "food",
      excludeTerms: Array.from({ length: 101 }, (_, index) => `term ${index}`),
    },
  ])(
    "rejects invalid discovery requests before calling the service",
    async (body) => {
      const res = await createApp().request("/api/discovery/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: "Invalid request",
        code: "VALIDATION_ERROR",
      });
      expect(state.discoverCards).not.toHaveBeenCalled();
    },
  );

  it("calls discoverCards for the signed-in user with a trimmed topic", async () => {
    state.discoverCards.mockResolvedValueOnce(validResponse);
    const res = await createApp().request("/api/discovery/cards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "VOCAB", topic: "  food  " }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(validResponse);
    expect(state.discoverCards).toHaveBeenCalledWith(state.userId, {
      type: "VOCAB",
      topic: "food",
    });
  });

  it("returns a clean 412 NO_AI_PROVIDER response", async () => {
    state.discoverCards.mockRejectedValueOnce(
      new HttpError(412, "NO_AI_PROVIDER", "No active AI provider configured"),
    );
    const res = await createApp().request("/api/discovery/cards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "VOCAB", topic: "food" }),
    });
    expect(res.status).toBe(412);
    expect(await res.json()).toEqual({
      error: "No active AI provider configured",
      code: "NO_AI_PROVIDER",
    });
  });

  it("forwards trimmed excludeTerms to the service", async () => {
    state.discoverCards.mockResolvedValueOnce(validResponse);
    const res = await createApp().request("/api/discovery/cards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "VOCAB",
        topic: "food",
        excludeTerms: ["  give up  ", "actual"],
      }),
    });
    expect(res.status).toBe(200);
    expect(state.discoverCards).toHaveBeenCalledWith(state.userId, {
      type: "VOCAB",
      topic: "food",
      excludeTerms: ["give up", "actual"],
    });
  });

  it("returns a clean 502 AI_FAILED response", async () => {
    state.discoverCards.mockRejectedValueOnce(
      new HttpError(502, "AI_FAILED", "AI discovery failed"),
    );
    const res = await createApp().request("/api/discovery/cards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "VOCAB", topic: "food" }),
    });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      error: "AI discovery failed",
      code: "AI_FAILED",
    });
  });
});
