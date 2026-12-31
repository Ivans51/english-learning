import { beforeAll, describe, expect, it } from "vitest";

let app: any;

beforeAll(async () => {
  const mod = await import("../../index");
  app = mod.default;
});

describe("auth guards", () => {
  it("GET /api/profile returns 401 without a session", async () => {
    const res = await app.request("/api/profile");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: "Unauthorized",
      code: "UNAUTHORIZED",
    });
  });

  it("PATCH /api/profile returns 401 without a session", async () => {
    const res = await app.request("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dailyReviewLimit: 10 }),
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: "Unauthorized",
      code: "UNAUTHORIZED",
    });
  });
});
