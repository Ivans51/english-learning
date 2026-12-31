import type { DiscoveryResponse } from "@english-learning/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { generateDiscoveryCards } from "./discovery.api";

vi.mock("@sentry/react", () => ({ captureException: vi.fn() }));

const response: DiscoveryResponse = {
  type: "COLLOCATION",
  topic: "work",
  cards: Array.from({ length: 5 }, (_, index) => ({
    id: `00000000-0000-4000-8000-00000000000${index}`,
    type: "COLLOCATION",
    term: `make decision ${index}`,
    translation: `tomar decisión ${index}`,
    context: {
      sentence: `We need to make decision ${index} today.`,
      translation: `Necesitamos tomar decisión ${index} hoy.`,
      targetSurface: `make decision ${index}`,
    },
    metadata: { pattern: "make + decision" },
    hint: `Pista ${index}`,
  })),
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

describe("generateDiscoveryCards", () => {
  it("POSTs the request and validates the five-card response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(response));
    vi.stubGlobal("fetch", fetchMock);

    const input = {
      type: "COLLOCATION" as const,
      topic: "work",
      excludeTerms: ["make decision 0", "give up"],
    };
    await expect(
      generateDiscoveryCards(input, "secret-token"),
    ).resolves.toEqual(response);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/discovery/cards");
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify(input));
    expect(new Headers(init.headers).get("Content-Type")).toBe(
      "application/json",
    );
    expect(new Headers(init.headers).get("Authorization")).toBe(
      "Bearer secret-token",
    );
  });

  it("preserves the clean AI_FAILED error from the server", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(
            { error: "AI discovery failed", code: "AI_FAILED" },
            502,
            "Bad Gateway",
          ),
        ),
    );

    await expect(
      generateDiscoveryCards({ type: "VOCAB", topic: "food" }, "token"),
    ).rejects.toMatchObject({
      status: 502,
      code: "AI_FAILED",
      message: "AI discovery failed",
    });
  });

  it("rejects a malformed payload before cards reach the deck", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          ...response,
          cards: response.cards.slice(0, 4),
        }),
      ),
    );

    await expect(
      generateDiscoveryCards({ type: "COLLOCATION", topic: "work" }, "token"),
    ).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });
});
