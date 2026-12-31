import { Hono } from "hono";
import { beforeAll, describe, expect, it } from "vitest";

import { routes as wordRoutes } from "../../modules/words/words.routes";

let app: any;

beforeAll(async () => {
  app = new Hono();
  app.route("/", wordRoutes);
});

describe("word validation", () => {
  it("POST /api/words with an empty term returns 400", async () => {
    const res = await app.request("/words", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ term: "" }),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: "Invalid request",
      code: "VALIDATION_ERROR",
    });
  });

  it.each(["1", "0", "yes", "TRUE", ""])(
    "GET /api/words with hideMastered=%j returns 400",
    async (value) => {
      const res = await app.request(
        `/words?hideMastered=${encodeURIComponent(value)}`,
      );
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: "Invalid request",
        code: "VALIDATION_ERROR",
      });
    },
  );
});
