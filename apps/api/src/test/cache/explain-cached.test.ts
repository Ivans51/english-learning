import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { words } from "../../db/schema";
import * as aiService from "../../modules/ai/ai.service";
import { getOrCreateByClerkId } from "../../modules/users/users.service";
import { routes as wordRoutes } from "../../modules/words/words.routes";

const TEST_CLERK_ID = "vitest_cache_user";
const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

describeDb("explain cached path", () => {
  let app: any;
  let cachedWordId: string;
  let spy: any;

  beforeAll(async () => {
    const db = getDb();
    const [row] = await db
      .select({ id: words.id })
      .from(words)
      .where(and(isNull(words.userId), isNotNull(words.sharedExplanation)))
      .limit(1);
    if (!row)
      throw new Error("seed must contain a word with a shared explanation");
    cachedWordId = row.id;

    await getOrCreateByClerkId(TEST_CLERK_ID);

    spy = vi.spyOn(aiService, "generateWordExplanation");

    app = new Hono();
    app.use("*", async (c: any, next: any) => {
      c.set("clerkUserId", TEST_CLERK_ID);
      await next();
    });
    app.route("/", wordRoutes);
  });

  afterAll(async () => {
    const db = getDb();
    const { users } = await import("../../db/schema");
    await db.delete(users).where(eq(users.clerkId, TEST_CLERK_ID));
    spy?.mockRestore();
  });

  it("returns the cached explanation and never calls Mistral", async () => {
    const res = await app.request(`/words/${cachedWordId}/explain`, {
      method: "POST",
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.aiExplanation?.definition).toBeTruthy();
    expect(spy).not.toHaveBeenCalled();
  });
});
