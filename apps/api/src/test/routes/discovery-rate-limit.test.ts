import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => {
  process.env.AI_RATE_LIMIT_MAX = "1";
  process.env.RATE_LIMIT_MAX = "0";
  return {
    discoverCards: vi.fn(async () => ({
      type: "VOCAB",
      topic: "food",
      cards: [],
    })),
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

describe("discovery rate limit", () => {
  it("enforces the per-minute AI limit on POST /api/discovery/cards", async () => {
    const app = new Hono();
    app.route("/api", routes);
    const send = () =>
      app.request("/api/discovery/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "VOCAB", topic: "food" }),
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
    expect(state.discoverCards).toHaveBeenCalledTimes(1);
  });
});
