import { Hono } from "hono";
import { beforeAll, describe, expect, it } from "vitest";

import { routes as studyRoutes } from "../../modules/study/study.routes";

const WORD_ID = "123e4567-e89b-12d3-a456-426614174000";

let app: Hono;

beforeAll(async () => {
  app = new Hono();
  app.route("/", studyRoutes);
});

describe("study validation", () => {
  it("POST complete with an average < 60 returns 400 before any auth/DB work", async () => {
    const res = await app.request(`/study/${WORD_ID}/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scores: {
          definition: 100,
          translation: 40,
          dictation: 40,
          speaking: 40,
        },
      }),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: "Invalid request",
      code: "VALIDATION_ERROR",
    });
  });

  it("POST complete with a score out of range returns 400", async () => {
    const res = await app.request(`/study/${WORD_ID}/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scores: {
          definition: 80,
          translation: 80,
          dictation: 80,
          speaking: 101,
        },
      }),
    });
    expect(res.status).toBe(400);
  });

  it("POST evaluate with an unknown mode returns 400", async () => {
    const res = await app.request(`/study/${WORD_ID}/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "grammar",
        promptText: "x",
        userAnswer: "y",
      }),
    });
    expect(res.status).toBe(400);
  });

  it("POST status with an unknown status returns 400", async () => {
    const res = await app.request(`/study/${WORD_ID}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "done" }),
    });
    expect(res.status).toBe(400);
  });

  it("POST evaluate with an unknown difficulty returns 400", async () => {
    const res = await app.request(`/study/${WORD_ID}/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "definition",
        promptText: "run",
        userAnswer: "correr",
        difficulty: "extreme",
      }),
    });
    expect(res.status).toBe(400);
  });

  it("POST pack with a malformed word id returns 404", async () => {
    const res = await app.request("/study/not-a-uuid/pack", { method: "POST" });
    expect(res.status).toBe(404);
  });
});
