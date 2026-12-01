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

  it("POST /api/words returns 401 without a session", async () => {
    const res = await app.request("/api/words", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ term: "hello" }),
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: "Unauthorized",
      code: "UNAUTHORIZED",
    });
  });
});
