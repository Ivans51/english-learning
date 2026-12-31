import { learningItemSchema, vaultQuerySchema } from "@english-learning/shared";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildVaultWhere,
  deleteLearningItem,
  listVault,
  masteryCondition,
  saveLearningItem,
  setLearningItemArchived,
  updateLearningItem,
} from "../../modules/learning-items/learning-items.service";
import {
  contextValues,
  createProxyDb,
  itemValues,
  makeContextRow,
  makeItemRow,
} from "../helpers/proxy-db";

const dbState = vi.hoisted(() => ({ db: null as unknown }));

vi.mock("../../db", () => ({
  getDb: () => dbState.db,
}));

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ITEM_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function useDb(db: unknown) {
  dbState.db = db;
}

const dialect = new PgDialect();
function compile(expression: Parameters<PgDialect["sqlToQuery"]>[0]) {
  const query = dialect.sqlToQuery(expression);
  return { sql: query.sql, params: query.params };
}

beforeEach(() => {
  dbState.db = null;
});

describe("learning items save", () => {
  it("saves through one atomic CTE, normalizes the term and inserts context", async () => {
    const item = makeItemRow({
      id: ITEM_ID,
      userId: USER_ID,
      term: "Give   UP",
      normalizedTerm: "give up",
      metadata: { baseVerb: "give" },
      nextReviewAt: new Date("2026-12-31T12:00:00.000Z"),
      intervalDays: 0,
      easeFactor: 2.5,
      masteryLevel: 0,
      lapseCount: 0,
      lastReviewResult: null,
      timesReviewed: 0,
      archivedAt: null,
    });
    const context = makeContextRow({
      userId: USER_ID,
      itemId: ITEM_ID,
      sentence: "The team had to give up on the launch.",
      targetSurface: "give up",
      source: "analyzer",
    });
    const proxy = createProxyDb((call) => {
      if (call.method === "execute") return [{ id: ITEM_ID }];
      if (call.sql.includes('from "item_contexts"')) {
        return [contextValues(context)];
      }
      if (call.sql.includes('from "learning_items"')) {
        return [itemValues(item)];
      }
      throw new Error(`unexpected query: ${call.sql}`);
    });
    useDb(proxy.db);

    const saved = await saveLearningItem(USER_ID, {
      term: "Give   UP",
      translation: "rendirse",
      type: "PHRASAL_VERB",
      phonetic: "/ɡɪv ʌp/",
      metadata: { baseVerb: "give" },
      source: "analyzer",
      context: {
        sentence: "The team had to give up on the launch.",
        translation: null,
        targetSurface: "give up",
      },
    });

    expect(learningItemSchema.parse(saved)).toEqual(saved);
    expect(saved.contexts).toHaveLength(1);
    expect(saved.contexts[0]?.source).toBe("analyzer");

    // Write upsert + context insert happen in a single statement.
    const writeCalls = proxy.calls.filter((call) => call.method === "execute");
    expect(writeCalls).toHaveLength(1);
    const write = writeCalls[0];
    expect(write).toBeDefined();
    if (!write) return;
    expect(write.sql).toContain("WITH upserted AS");
    expect(write.sql).toContain("INSERT INTO learning_items");
    expect(write.sql).toContain("ON CONFLICT (user_id, normalized_term, type)");
    expect(write.sql).toContain("DO UPDATE SET archived_at = NULL");
    expect(write.sql).toContain("INSERT INTO item_contexts");
    expect(write.sql).toContain("ON CONFLICT DO NOTHING");
    // New rows rely on the DB SRS defaults (due now, mastery 0, ease 2.5).
    expect(write.sql).not.toMatch(
      /INSERT INTO learning_items[^)]*next_review_at/i,
    );
    expect(write.sql).not.toMatch(
      /INSERT INTO learning_items[^)]*mastery_level/i,
    );
    expect(saved.srs).toMatchObject({
      masteryLevel: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      lapseCount: 0,
      timesReviewed: 0,
      lastReviewResult: null,
    });
    expect(write.sql).not.toContain(USER_ID);
    expect(write.sql).not.toContain("Give   UP");
    expect(write.params).toEqual(
      expect.arrayContaining([
        USER_ID,
        "Give   UP",
        "give up",
        "rendirse",
        "/ɡɪv ʌp/",
        "PHRASAL_VERB",
        JSON.stringify({ baseVerb: "give" }),
        "analyzer",
        "The team had to give up on the launch.",
        "give up",
      ]),
    );

    // Every read is scoped by the owner.
    for (const call of proxy.calls) {
      expect(call.params).toContain(USER_ID);
    }
  });

  it("preserves existing content/SRS/source on re-save and dedupes contexts", async () => {
    const existing = makeItemRow({
      id: ITEM_ID,
      userId: USER_ID,
      term: "give up",
      translation: "rendirse",
      source: "discovery",
      masteryLevel: 4,
      intervalDays: 20,
      easeFactor: 2.7,
      timesReviewed: 8,
      archivedAt: null,
    });
    const context = makeContextRow({
      userId: USER_ID,
      itemId: ITEM_ID,
      source: "manual",
    });
    const proxy = createProxyDb((call) => {
      if (call.method === "execute") return [{ id: ITEM_ID }];
      if (call.sql.includes('from "item_contexts"')) {
        return [contextValues(context)];
      }
      if (call.sql.includes('from "learning_items"')) {
        return [itemValues(existing)];
      }
      throw new Error(`unexpected query: ${call.sql}`);
    });
    useDb(proxy.db);

    const saved = await saveLearningItem(USER_ID, {
      term: "  GIVE   UP ",
      translation: "abandonar",
      type: "PHRASAL_VERB",
      metadata: { baseVerb: "give" },
      source: "analyzer",
      context: {
        sentence: "The team had to give up on the launch.",
        targetSurface: "give up",
      },
    });

    // On conflict only archive flag/update timestamp change; SRS/content/source stay.
    const write = proxy.calls.find((call) => call.method === "execute");
    expect(write?.sql).toMatch(
      /DO UPDATE SET archived_at = NULL, updated_at = now\(\)/i,
    );
    expect(write?.sql).not.toMatch(/DO UPDATE SET[^)]*translation/i);
    expect(write?.sql).not.toMatch(/DO UPDATE SET[^)]*mastery_level/i);
    expect(write?.sql).not.toMatch(/DO UPDATE SET[^)]*source/i);
    // A single context row is inserted; the unique index makes a repeated
    // normalized sentence a no-op.
    expect(write?.sql.match(/INSERT INTO item_contexts/gi)).toHaveLength(1);
    expect(write?.sql).toContain("ON CONFLICT DO NOTHING");
    expect(write?.params.filter((p) => p === "give up")).not.toHaveLength(0);
    const contextParams = write?.params.filter(
      (p) => p === "The team had to give up on the launch.",
    );
    expect(contextParams).toHaveLength(1);
    expect(saved.id).toBe(ITEM_ID);
    expect(saved.srs).toMatchObject({
      masteryLevel: 4,
      intervalDays: 20,
      easeFactor: 2.7,
      timesReviewed: 8,
    });
  });

  it("unarchives an existing archived item without touching its SRS", async () => {
    const archived = makeItemRow({
      id: ITEM_ID,
      userId: USER_ID,
      archivedAt: new Date("2026-12-20T12:00:00.000Z"),
      masteryLevel: 1,
    });
    const restored = makeItemRow({
      ...archived,
      archivedAt: null,
    });
    const proxy = createProxyDb((call) => {
      if (call.method === "execute") return [{ id: ITEM_ID }];
      if (call.sql.includes('from "item_contexts"')) return [];
      if (call.sql.includes('from "learning_items"')) {
        return [itemValues(restored)];
      }
      throw new Error(`unexpected query: ${call.sql}`);
    });
    useDb(proxy.db);

    const saved = await saveLearningItem(USER_ID, {
      term: "give up",
      translation: "rendirse",
      type: "PHRASAL_VERB",
      metadata: { baseVerb: "give" },
      source: "analyzer",
      context: {
        sentence: "The team had to give up on the launch.",
        targetSurface: "give up",
      },
    });

    const write = proxy.calls.find((call) => call.method === "execute");
    expect(write?.sql).toMatch(/DO UPDATE SET archived_at = NULL/i);
    expect(saved.archivedAt).toBeNull();
    expect(saved.srs.masteryLevel).toBe(archived.masteryLevel);
  });
});

describe("vault query", () => {
  it("builds user-scoped mastery buckets", () => {
    expect(compile(masteryCondition("new"))).toMatchObject({
      params: [0],
    });
    expect(compile(masteryCondition("learning")).params).toEqual([1, 2]);
    expect(compile(masteryCondition("review")).params).toEqual([3, 4]);
    expect(compile(masteryCondition("mastered")).params).toEqual([5]);
  });

  it("parameterizes search and status filters and always scopes by user", () => {
    const search = compile(
      buildVaultWhere(
        USER_ID,
        vaultQuerySchema.parse({ q: "50%_off", status: "all" }),
      ),
    );
    expect(search.sql).toMatch(/ilike/i);
    expect(search.params).toEqual([USER_ID, "%50\\%\\_off%", "%50\\%\\_off%"]);

    const active = compile(
      buildVaultWhere(USER_ID, vaultQuerySchema.parse({ status: "active" })),
    );
    expect(active.sql).toMatch(/archived_at.*is null/i);
    expect(active.params).toEqual([USER_ID]);

    const archived = compile(
      buildVaultWhere(USER_ID, vaultQuerySchema.parse({ status: "archived" })),
    );
    expect(archived.sql).toMatch(/archived_at.*is not null/i);
    expect(archived.params).toEqual([USER_ID]);

    const all = compile(
      buildVaultWhere(USER_ID, vaultQuerySchema.parse({ status: "all" })),
    );
    expect(all.sql).not.toMatch(/archived_at/i);
    expect(all.params).toEqual([USER_ID]);

    // Search matches either the term or the translation, parameterized.
    expect(search.sql).toMatch(/term.*ilike/i);
    expect(search.sql).toMatch(/translation.*ilike/i);
  });

  it("lists with filters, order, pagination, total, contexts and SRS", async () => {
    const first = makeItemRow({
      id: ITEM_ID,
      userId: USER_ID,
      masteryLevel: 3,
      intervalDays: 8,
      easeFactor: 2.6,
      lastReviewResult: "good",
      nextReviewAt: new Date("2027-01-08T12:00:00.000Z"),
      updatedAt: new Date("2027-01-01T12:00:00.000Z"),
    });
    const second = makeItemRow({
      id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      userId: USER_ID,
      term: "break down",
      normalizedTerm: "break down",
      translation: "descomponerse",
    });
    const context = makeContextRow({
      userId: USER_ID,
      itemId: ITEM_ID,
    });
    const proxy = createProxyDb((call) => {
      if (call.sql.includes("count(")) return [[42]];
      if (call.sql.includes('from "item_contexts"')) {
        return [contextValues(context)];
      }
      if (call.sql.includes('from "learning_items"')) {
        return [itemValues(first), itemValues(second)];
      }
      throw new Error(`unexpected query: ${call.sql}`);
    });
    useDb(proxy.db);

    const response = await listVault(
      USER_ID,
      vaultQuerySchema.parse({
        q: "50%_off",
        type: "PHRASAL_VERB",
        mastery: "review",
        status: "archived",
        page: 2,
        limit: 10,
      }),
    );

    expect(response.total).toBe(42);
    expect(response.page).toBe(2);
    expect(response.limit).toBe(10);
    expect(response.items).toHaveLength(2);
    expect(response.items[0]?.contexts).toHaveLength(1);
    expect(response.items[0]?.srs).toEqual({
      masteryLevel: 3,
      intervalDays: 8,
      easeFactor: 2.6,
      nextReviewAt: "2027-01-08T12:00:00.000Z",
      lapseCount: 0,
      timesReviewed: 2,
      lastReviewResult: "good",
    });
    expect(response.items[1]?.contexts).toEqual([]);

    const countCall = proxy.calls.find((call) => call.sql.includes("count("));
    const itemsCall = proxy.calls.find(
      (call) =>
        call.sql.includes('from "learning_items"') &&
        call.sql.includes("order by"),
    );
    const contextsCall = proxy.calls.find((call) =>
      call.sql.includes('from "item_contexts"'),
    );
    expect(countCall).toBeDefined();
    expect(itemsCall).toBeDefined();
    expect(contextsCall).toBeDefined();
    if (!itemsCall || !countCall || !contextsCall) return;

    expect(itemsCall.sql).toMatch(/archived_at.*is not null/i);
    expect(itemsCall.sql).toMatch(/type.*=/i);
    expect(itemsCall.sql).toMatch(/mastery_level.*in/i);
    expect(itemsCall.sql).toMatch(/ilike/i);
    expect(itemsCall.sql).toMatch(
      /order by.*updated_at.*desc.*created_at.*desc/i,
    );
    expect(itemsCall.sql).toMatch(/limit \$\d+ offset \$\d+/i);
    expect(itemsCall.params).toEqual(
      expect.arrayContaining([
        USER_ID,
        "PHRASAL_VERB",
        "%50\\%\\_off%",
        "%50\\%\\_off%",
        3,
        4,
        10,
        10,
      ]),
    );
    expect(countCall.params).toEqual(expect.arrayContaining([USER_ID]));
    expect(contextsCall.params).toEqual(
      expect.arrayContaining([USER_ID, ITEM_ID, second.id]),
    );
    // Contexts are returned newest first.
    expect(contextsCall.sql).toMatch(/order by.*created_at.*desc.*id.*desc/i);
    for (const call of proxy.calls) {
      expect(call.params).toContain(USER_ID);
    }
  });
});

describe("learning item mutations", () => {
  it("validates merged metadata before updating", async () => {
    const existing = makeItemRow({
      id: ITEM_ID,
      userId: USER_ID,
      type: "VOCAB",
      metadata: { partOfSpeech: "noun" },
    });
    const proxy = createProxyDb(() => [itemValues(existing)]);
    useDb(proxy.db);

    await expect(
      updateLearningItem(USER_ID, ITEM_ID, { metadata: {} }),
    ).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
    });
    expect(proxy.calls).toHaveLength(1);
    expect(proxy.calls[0]?.sql).toMatch(/select/i);

    useDb(createProxyDb(() => [itemValues(existing)]).db);
    await expect(
      updateLearningItem(USER_ID, ITEM_ID, {
        type: "IDIOM",
        metadata: { literalMeaning: "literal" },
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
    });
  });

  it("rejects changing type with existing metadata that misses new required fields", async () => {
    const existing = makeItemRow({
      id: ITEM_ID,
      userId: USER_ID,
      type: "VOCAB",
      metadata: { partOfSpeech: "noun" },
    });
    const proxy = createProxyDb(() => [itemValues(existing)]);
    useDb(proxy.db);

    await expect(
      updateLearningItem(USER_ID, ITEM_ID, { type: "PHRASAL_VERB" }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
    expect(proxy.calls).toHaveLength(1);
  });

  it("normalizes term updates, scopes by user and returns updated contexts", async () => {
    const existing = makeItemRow({
      id: ITEM_ID,
      userId: USER_ID,
      term: "give up",
      normalizedTerm: "give up",
    });
    const updated = makeItemRow({
      ...existing,
      term: "Give   UP",
      normalizedTerm: "give up",
      updatedAt: new Date("2027-01-01T12:00:00.000Z"),
    });
    const context = makeContextRow({ userId: USER_ID, itemId: ITEM_ID });
    const proxy = createProxyDb((call) => {
      if (call.sql.includes('from "item_contexts"')) {
        return [contextValues(context)];
      }
      if (call.sql.includes('update "learning_items"')) {
        return [itemValues(updated)];
      }
      if (call.sql.includes('from "learning_items"')) {
        return [itemValues(existing)];
      }
      throw new Error(`unexpected query: ${call.sql}`);
    });
    useDb(proxy.db);

    const result = await updateLearningItem(USER_ID, ITEM_ID, {
      term: "Give   UP",
    });
    expect(result.term).toBe("Give   UP");
    expect(result.normalizedTerm).toBe("give up");

    const updateCall = proxy.calls.find((call) =>
      call.sql.includes('update "learning_items"'),
    );
    expect(updateCall).toBeDefined();
    if (!updateCall) return;
    expect(updateCall.sql).toMatch(/set/i);
    expect(updateCall.sql).toMatch(/where.*id.*=.*and.*user_id/i);
    expect(updateCall.params).toEqual(
      expect.arrayContaining(["Give   UP", "give up", ITEM_ID, USER_ID]),
    );
    for (const call of proxy.calls) {
      expect(call.params).toContain(USER_ID);
    }
  });

  it("maps unique violations to 409 ITEM_EXISTS", async () => {
    const existing = makeItemRow({
      id: ITEM_ID,
      userId: USER_ID,
      type: "VOCAB",
      metadata: { partOfSpeech: "noun" },
    });
    const proxy = createProxyDb((call) => {
      if (call.sql.includes('update "learning_items"')) {
        throw Object.assign(new Error("duplicate"), { code: "23505" });
      }
      return [itemValues(existing)];
    });
    useDb(proxy.db);

    await expect(
      updateLearningItem(USER_ID, ITEM_ID, { term: "other" }),
    ).rejects.toMatchObject({
      status: 409,
      code: "ITEM_EXISTS",
    });
  });

  it("returns 404 without writing for missing or foreign items", async () => {
    const proxy = createProxyDb(() => []);
    useDb(proxy.db);
    await expect(
      updateLearningItem(USER_ID, ITEM_ID, { translation: "nuevo" }),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(proxy.calls).toHaveLength(1);
    expect(proxy.calls[0]?.params).toEqual(
      expect.arrayContaining([ITEM_ID, USER_ID]),
    );
    expect(
      proxy.calls.some((call) => call.sql.includes('update "learning_items"')),
    ).toBe(false);

    const invalid = createProxyDb(() => []);
    useDb(invalid.db);
    await expect(
      updateLearningItem(USER_ID, "not-a-uuid", { translation: "nuevo" }),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(invalid.calls).toHaveLength(0);
  });

  it("archives and restores scoped by owner", async () => {
    const archivedAt = new Date("2027-01-03T12:00:00.000Z");
    const archivedRow = makeItemRow({
      id: ITEM_ID,
      userId: USER_ID,
      archivedAt,
    });
    const proxy = createProxyDb((call) => {
      if (call.sql.includes('from "item_contexts"')) return [];
      if (call.sql.includes('update "learning_items"')) {
        return [itemValues(archivedRow)];
      }
      throw new Error(`unexpected query: ${call.sql}`);
    });
    useDb(proxy.db);

    const archived = await setLearningItemArchived(USER_ID, ITEM_ID, true);
    expect(archived.archivedAt).toBe(archivedAt.toISOString());
    const updateCall = proxy.calls.find((call) =>
      call.sql.includes('update "learning_items"'),
    );
    expect(updateCall?.params).toEqual(
      expect.arrayContaining([ITEM_ID, USER_ID]),
    );
    expect(updateCall?.sql).toMatch(/archived_at.*=.*\$\d+/i);
    expect(updateCall?.sql).toMatch(/user_id.*=.*\$\d+/i);

    const restoredRow = makeItemRow({
      id: ITEM_ID,
      userId: USER_ID,
      archivedAt: null,
    });
    const restoreProxy = createProxyDb((call) => {
      if (call.sql.includes('from "item_contexts"')) return [];
      return [itemValues(restoredRow)];
    });
    useDb(restoreProxy.db);
    const restored = await setLearningItemArchived(USER_ID, ITEM_ID, false);
    expect(restored.archivedAt).toBeNull();
    expect(restoreProxy.calls[0]?.params).toEqual(
      expect.arrayContaining([ITEM_ID, USER_ID]),
    );
  });

  it("returns 404 without side effects when archiving a missing item", async () => {
    const proxy = createProxyDb(() => []);
    useDb(proxy.db);
    await expect(
      setLearningItemArchived(USER_ID, ITEM_ID, true),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(proxy.calls).toHaveLength(1);
    expect(proxy.calls[0]?.params).toEqual(
      expect.arrayContaining([ITEM_ID, USER_ID]),
    );
  });

  it("deletes a user-owned item and returns 404 for missing/foreign ids", async () => {
    const proxy = createProxyDb(() => [[ITEM_ID]]);
    useDb(proxy.db);
    await expect(deleteLearningItem(USER_ID, ITEM_ID)).resolves.toBeUndefined();
    expect(proxy.calls).toHaveLength(1);
    expect(proxy.calls[0]?.sql).toMatch(/delete from "learning_items"/i);
    expect(proxy.calls[0]?.params).toEqual(
      expect.arrayContaining([ITEM_ID, USER_ID]),
    );

    const missing = createProxyDb(() => []);
    useDb(missing.db);
    await expect(deleteLearningItem(USER_ID, ITEM_ID)).rejects.toMatchObject({
      status: 404,
      code: "NOT_FOUND",
    });
    expect(missing.calls).toHaveLength(1);
    expect(missing.calls[0]?.params).toEqual(
      expect.arrayContaining([ITEM_ID, USER_ID]),
    );
  });
});
