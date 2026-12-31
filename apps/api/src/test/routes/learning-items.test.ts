import { learningItemSchema } from "@english-learning/shared";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../../lib/errors";
import { routes } from "../../modules/learning-items/learning-items.routes";
import {
  contextValues,
  createProxyDb,
  itemValues,
  makeContextRow,
  makeItemRow,
} from "../helpers/proxy-db";

const state = vi.hoisted(() => ({
  db: null as unknown,
  userId: "11111111-1111-4111-8111-111111111111",
}));

vi.mock("../../db", () => ({
  getDb: () => state.db,
}));

vi.mock("../../middlewares/auth.middleware", () => ({
  withUser: async (c: any, next: () => Promise<void>) => {
    c.set("user", { id: state.userId });
    c.set("clerkUserId", "clerk_test");
    await next();
  },
}));

const ITEM_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function createApp() {
  const app = new Hono();
  app.onError((err, c) => {
    if (err instanceof HttpError) {
      return c.json(
        { error: err.message, code: err.code },
        err.status as 400 | 404 | 409 | 502,
      );
    }
    return c.json(
      { error: "Internal server error", code: "INTERNAL_ERROR" },
      500,
    );
  });
  app.route("/api", routes);
  return app;
}

function useDb(db: unknown) {
  state.db = db;
}

beforeEach(() => {
  state.db = null;
  state.userId = "11111111-1111-4111-8111-111111111111";
});

describe("learning-items routes", () => {
  it("validates save body before touching the database", async () => {
    const proxy = createProxyDb(() => []);
    useDb(proxy.db);
    const res = await createApp().request("/api/learning-items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        term: "give up",
        translation: "rendirse",
        type: "PHRASAL_VERB",
        source: "manual",
      }),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: "Invalid request",
      code: "VALIDATION_ERROR",
    });
    expect(proxy.calls).toHaveLength(0);
  });

  it("validates Vault query bounds", async () => {
    const proxy = createProxyDb(() => []);
    useDb(proxy.db);
    const res = await createApp().request("/api/learning-items?limit=101");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: "Invalid request",
      code: "VALIDATION_ERROR",
    });
    expect(proxy.calls).toHaveLength(0);
  });

  it("saves and returns a 201 learning item scoped to the signed-in user", async () => {
    const item = makeItemRow({
      id: ITEM_ID,
      userId: state.userId,
      term: "give up",
      normalizedTerm: "give up",
      translation: "rendirse",
      metadata: { baseVerb: "give" },
      source: "analyzer",
    });
    const context = makeContextRow({
      userId: state.userId,
      itemId: ITEM_ID,
      source: "analyzer",
    });
    const proxy = createProxyDb((call) => {
      if (call.method === "execute") return [{ id: ITEM_ID }];
      if (call.sql.includes('from "item_contexts"')) {
        return [contextValues(context)];
      }
      return [itemValues(item)];
    });
    useDb(proxy.db);

    const res = await createApp().request("/api/learning-items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        term: "give up",
        translation: "rendirse",
        type: "PHRASAL_VERB",
        metadata: { baseVerb: "give" },
        source: "analyzer",
        context: {
          sentence: "The team had to give up on the launch.",
          targetSurface: "give up",
        },
      }),
    });
    expect(res.status).toBe(201);
    const body = learningItemSchema.parse(await res.json());
    expect(body.id).toBe(ITEM_ID);
    expect(body.contexts).toHaveLength(1);
    expect(proxy.calls[0]?.params).toContain(state.userId);
  });

  it("lists the Vault scoped to the signed-in user", async () => {
    const item = makeItemRow({ id: ITEM_ID, userId: state.userId });
    const proxy = createProxyDb((call) => {
      if (call.sql.includes("count(")) return [[1]];
      if (call.sql.includes('from "item_contexts"')) return [];
      return [itemValues(item)];
    });
    useDb(proxy.db);

    const res = await createApp().request("/api/learning-items?status=active");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ total: 1, page: 1, limit: 50 });
    expect(body.items[0].id).toBe(ITEM_ID);
    for (const call of proxy.calls) {
      expect(call.params).toContain(state.userId);
    }
  });

  it("returns 404 for a missing/foreign item on GET, archive and delete", async () => {
    const proxy = createProxyDb(() => []);
    useDb(proxy.db);
    const app = createApp();

    const getRes = await app.request(`/api/learning-items/${ITEM_ID}`);
    expect(getRes.status).toBe(404);
    expect(await getRes.json()).toEqual({
      error: "Learning item not found",
      code: "NOT_FOUND",
    });

    const archiveRes = await app.request(
      `/api/learning-items/${ITEM_ID}/archive`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived: true }),
      },
    );
    expect(archiveRes.status).toBe(404);
    expect(await archiveRes.json()).toEqual({
      error: "Learning item not found",
      code: "NOT_FOUND",
    });
    expect(proxy.calls).toHaveLength(2);
    for (const call of proxy.calls) {
      expect(call.params).toContain(state.userId);
    }

    const deleteRes = await app.request(`/api/learning-items/${ITEM_ID}`, {
      method: "DELETE",
    });
    expect(deleteRes.status).toBe(404);
    expect(proxy.calls).toHaveLength(3);
    expect(proxy.calls[2]?.params).toContain(state.userId);
  });

  it("maps merged metadata validation failures to 400 and conflicts to 409", async () => {
    const existing = makeItemRow({
      id: ITEM_ID,
      userId: state.userId,
      type: "VOCAB",
      metadata: { partOfSpeech: "noun" },
    });
    const validationProxy = createProxyDb(() => [itemValues(existing)]);
    useDb(validationProxy.db);
    const validationRes = await createApp().request(
      `/api/learning-items/${ITEM_ID}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "PHRASAL_VERB" }),
      },
    );
    expect(validationRes.status).toBe(400);
    expect(await validationRes.json()).toEqual({
      error: "metadata.baseVerb is required for PHRASAL_VERB",
      code: "VALIDATION_ERROR",
    });
    expect(validationProxy.calls).toHaveLength(1);

    const conflictProxy = createProxyDb((call) => {
      if (call.sql.includes('update "learning_items"')) {
        throw Object.assign(new Error("duplicate"), { code: "23505" });
      }
      return [itemValues(existing)];
    });
    useDb(conflictProxy.db);
    const conflictRes = await createApp().request(
      `/api/learning-items/${ITEM_ID}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ term: "other" }),
      },
    );
    expect(conflictRes.status).toBe(409);
    expect(await conflictRes.json()).toEqual({
      error: "Item already exists",
      code: "ITEM_EXISTS",
    });
  });

  it("returns an empty 204 when deleting an owned item", async () => {
    const proxy = createProxyDb(() => [[ITEM_ID]]);
    useDb(proxy.db);
    const res = await createApp().request(`/api/learning-items/${ITEM_ID}`, {
      method: "DELETE",
    });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(proxy.calls).toHaveLength(1);
    expect(proxy.calls[0]?.sql).toMatch(/delete from "learning_items"/i);
    expect(proxy.calls[0]?.params).toContain(state.userId);
  });
});
