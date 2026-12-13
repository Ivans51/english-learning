import { Hono } from "hono";
import { beforeAll, describe, expect, it } from "vitest";

import { routes as translateRoutes } from "../../modules/translate/translate.routes";

let app: any;

beforeAll(async () => {
  app = new Hono();
  app.route("/", translateRoutes);
});

describe("translate validation", () => {
  it("POST /translate with empty text returns 400", async () => {
    const res = await app.request("/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "   " }),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: "Invalid request",
      code: "VALIDATION_ERROR",
    });
  });

  it("POST /translate with an unknown target returns 400", async () => {
    const res = await app.request("/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "hola", target: "fr" }),
    });
    expect(res.status).toBe(400);
  });

  it("POST /translate with no text returns 400", async () => {
    const res = await app.request("/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });
});
