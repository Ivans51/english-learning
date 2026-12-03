import { eq } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { topics, users } from "../../db/schema";
import { HttpError } from "../../lib/errors";
import * as aiService from "../../modules/ai/ai.service";
import { routes as topicRoutes } from "../../modules/topics/topics.routes";
import { getOrCreateByClerkId } from "../../modules/users/users.service";

const TEST_CLERK_ID = "vitest_topic_generate_user";
const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

const TITLE = "Reported Speech";
const DRAFT = {
  summary: "Cómo contar lo que otra persona dijo.",
  level: "B1",
} as const;

describeDb("POST /topics/generate + DELETE /topics/:slug", () => {
  let app: any;
  let spy: any;
  const createdSlugs: string[] = [];

  beforeAll(async () => {
    await getOrCreateByClerkId(TEST_CLERK_ID);

    spy = vi.spyOn(aiService, "generateTopicDraft").mockResolvedValue({
      ...DRAFT,
    });

    app = new Hono();
    // Same error contract as index.ts: HttpError → { error, code }.
    app.onError((err: unknown, c: Context) => {
      if (err instanceof HttpError) {
        return c.json(
          { error: err.message, code: err.code },
          err.status as ContentfulStatusCode,
        );
      }
      return c.json(
        { error: "Internal server error", code: "INTERNAL_ERROR" },
        500,
      );
    });
    app.use("*", async (c: any, next: any) => {
      c.set("clerkUserId", TEST_CLERK_ID);
      await next();
    });
    app.route("/", topicRoutes);
  });

  afterAll(async () => {
    const db = getDb();
    for (const slug of createdSlugs) {
      await db.delete(topics).where(eq(topics.slug, slug));
    }
    await db.delete(users).where(eq(users.clerkId, TEST_CLERK_ID));
    spy?.mockRestore();
  });

  it("creates the topic from the typed title, content deferred", async () => {
    const res = await app.request("/topics/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: ` ${TITLE} ` }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    createdSlugs.push(body.slug);

    // The title comes from the student; only summary/level come from the AI.
    expect(body.title).toBe(TITLE);
    expect(body.slug).toBe("reported-speech");
    expect(body.summary).toBe(DRAFT.summary);
    expect(body.level).toBe("B1");
    expect(body.canDelete).toBe(true);
    // The explanation is still generated lazily on the first open.
    expect(body.contentAi).toBeNull();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ title: TITLE }));

    const [row] = await getDb()
      .select()
      .from(topics)
      .where(eq(topics.slug, "reported-speech"));
    expect(row?.createdByUserId).toBeTruthy();
  });

  it("rejects an empty title before calling the AI", async () => {
    const res = await app.request("/topics/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "   " }),
    });
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("VALIDATION_ERROR");
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("rejects a title that is already in the list", async () => {
    const res = await app.request("/topics/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: TITLE }),
    });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("TOPIC_EXISTS");
    // Nothing was generated for a duplicate.
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("marks official topics as not deletable", async () => {
    const res = await app.request("/topics");
    expect(res.status).toBe(200);
    const list = await res.json();
    const official = list.find((t: any) => t.slug === "has-vs-have");
    expect(official?.canDelete).toBe(false);
  });

  it("deletes the student's own topic", async () => {
    const res = await app.request("/topics/reported-speech", {
      method: "DELETE",
    });
    expect(res.status).toBe(200);
    expect((await res.json()).success).toBe(true);
    createdSlugs.splice(0);

    const [row] = await getDb()
      .select()
      .from(topics)
      .where(eq(topics.slug, "reported-speech"));
    expect(row).toBeUndefined();
  });

  it("refuses to delete official or unknown topics", async () => {
    const official = await app.request("/topics/has-vs-have", {
      method: "DELETE",
    });
    expect(official.status).toBe(404);

    const unknown = await app.request("/topics/does-not-exist", {
      method: "DELETE",
    });
    expect(unknown.status).toBe(404);
  });
});
