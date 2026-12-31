import type { LearningItem } from "@english-learning/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  deleteLearningItem,
  getVault,
  saveLearningItem,
  setLearningItemArchived,
  updateLearningItem,
} from "./vault.api";

vi.mock("@sentry/react", () => ({ captureException: vi.fn() }));

const itemId = "11111111-1111-4111-8111-111111111111";

const item: LearningItem = {
  id: itemId,
  term: "gonna",
  normalizedTerm: "gonna",
  translation: "going to",
  phonetic: null,
  type: "REDUCTION",
  metadata: { fullForm: "going to" },
  source: "manual",
  srs: {
    masteryLevel: 0,
    intervalDays: 0,
    easeFactor: 2.5,
    nextReviewAt: "2026-12-31T10:00:00.000Z",
    lapseCount: 0,
    timesReviewed: 0,
    lastReviewResult: null,
  },
  contexts: [],
  archivedAt: null,
  createdAt: "2026-12-31T10:00:00.000Z",
  updatedAt: "2026-12-31T10:00:00.000Z",
};

function jsonResponse(body: unknown, status = 200, statusText = "OK") {
  return new Response(JSON.stringify(body), {
    status,
    statusText,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getVault", () => {
  it("serializes filters, pagination, and auth into the request", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ items: [item], total: 1, page: 2, limit: 20 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await getVault(
      {
        q: "give up",
        type: "PHRASAL_VERB",
        mastery: "learning",
        status: "active",
        page: 2,
        limit: 20,
      },
      "secret-token",
    );

    expect(result.items).toEqual([item]);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "/api/learning-items?q=give+up&type=PHRASAL_VERB&mastery=learning&status=active&page=2&limit=20",
    );
    expect(new Headers(init.headers).get("Authorization")).toBe(
      "Bearer secret-token",
    );
  });

  it("omits empty filters from the query string", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ items: [], total: 0, page: 1, limit: 20 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await getVault({ status: "active" }, null);

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/learning-items?status=active");
  });
});

describe("learning item mutations", () => {
  it("saves an item with POST and the JSON body", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(item));
    vi.stubGlobal("fetch", fetchMock);

    const input = {
      term: "gonna",
      translation: "going to",
      type: "REDUCTION" as const,
      metadata: { fullForm: "going to" },
      source: "manual" as const,
    };
    await expect(saveLearningItem(input, "token")).resolves.toEqual(item);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/learning-items");
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify(input));
    expect(new Headers(init.headers).get("Content-Type")).toBe(
      "application/json",
    );
  });

  it("updates an item with PATCH and encodes the id", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(item));
    vi.stubGlobal("fetch", fetchMock);

    await updateLearningItem("item/id", { translation: "going to" }, "token");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/learning-items/item%2Fid");
    expect(init.method).toBe("PATCH");
    expect(init.body).toBe(JSON.stringify({ translation: "going to" }));
  });

  it("archives an item with POST", async () => {
    const archivedItem = {
      ...item,
      archivedAt: "2026-12-31T11:00:00.000Z",
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(archivedItem));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      setLearningItemArchived(itemId, true, "token"),
    ).resolves.toEqual(archivedItem);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`/api/learning-items/${itemId}/archive`);
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ archived: true }));
  });

  it("deletes an item and accepts an empty 204 response", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(deleteLearningItem(itemId, "token")).resolves.toBeUndefined();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`/api/learning-items/${itemId}`);
    expect(init.method).toBe("DELETE");
  });

  it("preserves a 409 ITEM_EXISTS server error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(
          {
            error: "An item with this term and type already exists",
            code: "ITEM_EXISTS",
          },
          409,
          "Conflict",
        ),
      ),
    );

    await expect(
      updateLearningItem(itemId, { term: "gonna" }, "token"),
    ).rejects.toMatchObject({
      status: 409,
      code: "ITEM_EXISTS",
      message: "An item with this term and type already exists",
    });
  });
});
