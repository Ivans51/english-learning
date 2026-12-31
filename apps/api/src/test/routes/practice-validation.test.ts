import { Hono } from "hono";
import { beforeAll, describe, expect, it } from "vitest";

import { routes as practiceRoutes } from "../../modules/practice/practice.routes";

let app: Hono;

beforeAll(() => {
  app = new Hono();
  app.route("/", practiceRoutes);
});

describe("practice validation", () => {
  it.each([{}, { text: "" }, { text: "   " }, { text: "x".repeat(401) }])(
    "POST /practice/tts rejects invalid text before calling TTS",
    async (body) => {
      const res = await app.request("/practice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: "Invalid request",
        code: "VALIDATION_ERROR",
      });
    },
  );
});
