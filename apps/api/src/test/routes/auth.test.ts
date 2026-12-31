import { beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.CLERK_SECRET_KEY = "sk_test_stub";
  process.env.RATE_LIMIT_MAX = "0";
});

vi.mock("@hono/clerk-auth", () => ({
  clerkMiddleware: () => async (_c: unknown, next: () => Promise<void>) =>
    next(),
  getAuth: () => ({ userId: null }),
}));

let app: any;

beforeAll(async () => {
  const mod = await import("../../index");
  app = mod.default;
});

const unauthorized = {
  error: "Unauthorized",
  code: "UNAUTHORIZED",
};

describe("auth guards", () => {
  it("GET /api/profile returns 401 without a session", async () => {
    const res = await app.request("/api/profile");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(unauthorized);
  });

  it("PATCH /api/profile returns 401 without a session", async () => {
    const res = await app.request("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dailyReviewLimit: 10 }),
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(unauthorized);
  });

  it("GET /api/learning-items returns 401 without a session", async () => {
    const res = await app.request("/api/learning-items");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(unauthorized);
  });

  it("POST /api/learning-items returns 401 without a session", async () => {
    const res = await app.request("/api/learning-items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        term: "give up",
        translation: "rendirse",
        type: "PHRASAL_VERB",
        metadata: { baseVerb: "give" },
        source: "manual",
      }),
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(unauthorized);
  });

  it("POST /api/discovery/cards returns 401 without a session", async () => {
    const res = await app.request("/api/discovery/cards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "VOCAB", topic: "food" }),
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(unauthorized);
  });

  it("GET /api/study/queue returns 401 without a session", async () => {
    const res = await app.request("/api/study/queue");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(unauthorized);
  });

  it("POST /api/study/:itemId/exercise returns 401 without a session", async () => {
    const res = await app.request(
      "/api/study/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/exercise",
      { method: "POST" },
    );
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(unauthorized);
  });

  it("POST /api/study/exercises/:id/answer returns 401 without a session", async () => {
    const res = await app.request(
      "/api/study/exercises/cccccccc-cccc-4ccc-8ccc-cccccccccccc/answer",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer: "give up" }),
      },
    );
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(unauthorized);
  });

  it("POST /api/translate returns 401 without a session", async () => {
    const res = await app.request("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "hello" }),
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(unauthorized);
  });
});
