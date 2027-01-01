import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../../lib/errors";

const state = vi.hoisted(() => {
  process.env.AI_RATE_LIMIT_MAX = "100";
  process.env.RATE_LIMIT_MAX = "0";
  return {
    analyzeText: vi.fn(),
    userId: "11111111-1111-4111-8111-111111111111",
  };
});

vi.mock("../../modules/analyzer/analyzer.service", () => ({
  analyzeText: state.analyzeText,
}));

vi.mock("../../middlewares/auth.middleware", () => ({
  withUser: async (c: any, next: () => Promise<void>) => {
    c.set("user", { id: state.userId });
    c.set("clerkUserId", "clerk_test");
    await next();
  },
}));

import { routes } from "../../modules/analyzer/analyzer.routes";

const validResponse = {
  detectedSource: "en",
  translations: ["rendirse"],
  phonetic: "/ɡɪv ʌp/",
  partOfSpeech: "phrasal verb",
  expressions: [
    {
      term: "give up",
      type: "PHRASAL_VERB",
      translation: "rendirse",
      context: {
        sentence: "They had to give up.",
        translation: "Tuvieron que rendirse.",
        targetSurface: "give up",
      },
      metadata: { baseVerb: "give" },
    },
  ],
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
  state.analyzeText.mockReset();
  state.userId = "11111111-1111-4111-8111-111111111111";
});

describe("analyzer routes", () => {
  it.each([
    {},
    { text: "" },
    { text: "   " },
    { text: "x".repeat(5001) },
    { text: "hello", source: "fr" },
    { text: "hello", target: "fr" },
  ])(
    "rejects invalid analyzer requests before calling the service",
    async (body) => {
      const res = await createApp().request("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: "Invalid request",
        code: "VALIDATION_ERROR",
      });
      expect(state.analyzeText).not.toHaveBeenCalled();
    },
  );

  it("calls analyzeText for the signed-in user with defaults applied", async () => {
    state.analyzeText.mockResolvedValueOnce(validResponse);
    const res = await createApp().request("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "They had to give up." }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(validResponse);
    expect(state.analyzeText).toHaveBeenCalledWith(state.userId, {
      text: "They had to give up.",
      source: "auto",
      target: "es",
    });
  });

  it("passes explicit source and target through", async () => {
    state.analyzeText.mockResolvedValueOnce(validResponse);
    const res = await createApp().request("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "Hola mundo",
        source: "es",
        target: "en",
      }),
    });
    expect(res.status).toBe(200);
    expect(state.analyzeText).toHaveBeenCalledWith(state.userId, {
      text: "Hola mundo",
      source: "es",
      target: "en",
    });
  });

  it("returns a clean 412 NO_AI_PROVIDER response", async () => {
    state.analyzeText.mockRejectedValueOnce(
      new HttpError(412, "NO_AI_PROVIDER", "No active AI provider configured"),
    );
    const res = await createApp().request("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "hello" }),
    });
    expect(res.status).toBe(412);
    expect(await res.json()).toEqual({
      error: "No active AI provider configured",
      code: "NO_AI_PROVIDER",
    });
  });

  it("returns a clean 502 AI_FAILED response", async () => {
    state.analyzeText.mockRejectedValueOnce(
      new HttpError(502, "AI_FAILED", "AI analysis failed"),
    );
    const res = await createApp().request("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "hello" }),
    });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      error: "AI analysis failed",
      code: "AI_FAILED",
    });
  });
});
