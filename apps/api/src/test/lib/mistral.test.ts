import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { completeJson } from "../../lib/mistral";

const input = {
  system: "Return a JSON object.",
  user: "Give an example.",
  schema: z.object({ example: z.string() }),
  provider: {
    baseUrl: "https://provider.example/v1",
    apiKey: "test-key",
    model: "test-model",
  },
};
const encoder = new TextEncoder();
const responseBudget = 1024 * 1024;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("custom provider response limits", () => {
  it("accepts valid JSON at the byte limit, including UTF-8 split across chunks", async () => {
    const json = JSON.stringify({
      choices: [{ message: { content: '{"example":"café"}' } }],
      usage: { total_tokens: 7 },
    });
    const split = json.indexOf("é");
    const prefix = encoder.encode(json.slice(0, split));
    const suffix = encoder.encode(json.slice(split + 1));
    const first = new Uint8Array(responseBudget - suffix.length - 1);
    first.fill(32);
    first.set(prefix, first.length - prefix.length - 1);
    first[first.length - 1] = 0xc3;
    const last = new Uint8Array(1 + suffix.length);
    last[0] = 0xa9;
    last.set(suffix, 1);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(first);
              controller.enqueue(last);
              controller.close();
            },
          }),
        ),
      ),
    );

    await expect(completeJson(input)).resolves.toEqual({
      data: { example: "café" },
      tokens: 7,
    });
  });

  it("rejects a success body over the cumulative byte limit and cancels it", async () => {
    const cancel = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new Uint8Array(responseBudget));
              controller.enqueue(Uint8Array.of(32));
            },
            cancel,
          }),
        ),
      ),
    );

    await expect(completeJson(input)).rejects.toMatchObject({
      code: "AI_FAILED",
      status: 502,
    });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("retains an HTTP error's status and cancels after a bounded preview", async () => {
    const cancel = vi.fn();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(encoder.encode("x".repeat(2048)));
            },
            cancel,
          }),
          { status: 503 },
        ),
      ),
    );

    await expect(completeJson(input)).rejects.toMatchObject({
      code: "AI_FAILED",
      message: "AI provider request failed (503)",
    });
    expect(cancel).toHaveBeenCalledOnce();
    expect(log).toHaveBeenCalledWith(
      "ai provider responded with error:",
      503,
      "x".repeat(300),
    );
  });

  it("keeps the request deadline active after response headers arrive", async () => {
    const deadline = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(deadline.signal);
    let bodyStarted!: () => void;
    const reading = new Promise<void>((resolve) => {
      bodyStarted = resolve;
    });
    const fetch = vi.fn((_url: string, options: RequestInit) =>
      Promise.resolve(
        new Response(
          new ReadableStream<Uint8Array>(
            {
              start(controller) {
                options.signal?.addEventListener("abort", () => {
                  controller.error(options.signal?.reason);
                });
              },
              pull() {
                bodyStarted();
              },
            },
            { highWaterMark: 0 },
          ),
        ),
      ),
    );
    vi.stubGlobal("fetch", fetch);

    const completion = completeJson(input);
    const result = expect(completion).rejects.toMatchObject({
      code: "AI_FAILED",
    });
    await reading;
    deadline.abort();
    await result;
    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ signal: deadline.signal }),
    );
  });
});
