import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { apiJson, apiJsonBody } from "./api";

vi.mock("@sentry/react", () => ({ captureException: vi.fn() }));

const schema = z.object({ id: z.string(), count: z.number() });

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

describe("apiJson", () => {
  it("returns the parsed response when it matches the schema", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ id: "w1", count: 2 })),
    );

    await expect(apiJson("/api/test", "token", schema)).resolves.toEqual({
      id: "w1",
      count: 2,
    });
  });

  it("sends the auth header when a token is provided", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ id: "w1", count: 2 }));
    vi.stubGlobal("fetch", fetchMock);

    await apiJson("/api/test", "secret-token", schema);

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(new Headers(init.headers).get("Authorization")).toBe(
      "Bearer secret-token",
    );
  });

  it("throws a clear ApiError when the response shape is invalid", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementation(async () =>
          jsonResponse({ id: "w1", count: "nope" }),
        ),
    );

    await expect(
      apiJson("/api/study/queue", null, schema),
    ).rejects.toMatchObject({
      status: 200,
      code: "INVALID_RESPONSE",
      message: expect.stringContaining("/api/study/queue"),
    });
    await expect(apiJson("/api/study/queue", null, schema)).rejects.toThrow(
      /count:.*number/i,
    );
  });

  it("throws a clear ApiError when the response is not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("not json", { status: 200 })),
    );

    await expect(
      apiJson("/api/study/queue", null, schema),
    ).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
      message: expect.stringContaining("not valid JSON"),
    });
  });

  it("preserves server errors as ApiError with status, code and message", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(
            { error: "You already have this word", code: "WORD_EXISTS" },
            409,
            "Conflict",
          ),
        ),
    );

    await expect(
      apiJson("/api/study/queue", null, schema),
    ).rejects.toMatchObject({
      status: 409,
      code: "WORD_EXISTS",
      message: "You already have this word",
    });
  });
});

describe("apiJsonBody", () => {
  it("sends JSON and validates the response", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ id: "created", count: 1 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      apiJsonBody("/api/test", null, "POST", { term: "hello" }, schema),
    ).resolves.toEqual({ id: "created", count: 1 });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Content-Type")).toBe(
      "application/json",
    );
    expect(init.body).toBe(JSON.stringify({ term: "hello" }));
  });
});
