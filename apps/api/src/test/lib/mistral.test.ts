import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { env } from "../../config/env";
import { completeJson } from "../../lib/mistral";

const encoder = new TextEncoder();
const responseBudget = 1024 * 1024;
const previousOrigins = env.AI_PROVIDER_PRIVATE_ORIGINS;

let server: Server | undefined;

afterEach(async () => {
  vi.restoreAllMocks();
  env.AI_PROVIDER_PRIVATE_ORIGINS = previousOrigins;
  if (server) {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server?.close(() => resolve()));
    server = undefined;
  }
});

async function startServer(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
): Promise<string> {
  const started = createServer(handler);
  server = started;
  await new Promise<void>((resolve) => started.listen(0, "127.0.0.1", resolve));
  const { port } = started.address() as AddressInfo;
  const origin = `http://127.0.0.1:${port}`;
  env.AI_PROVIDER_PRIVATE_ORIGINS = origin;
  return origin;
}

const inputFor = (origin: string) => ({
  system: "Return a JSON object.",
  user: "Give an example.",
  schema: z.object({ example: z.string() }),
  provider: {
    baseUrl: `${origin}/v1`,
    apiKey: "test-key",
    model: "test-model",
  },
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

    const origin = await startServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.write(first);
      res.end(last);
    });

    await expect(completeJson(inputFor(origin))).resolves.toEqual({
      data: { example: "café" },
      tokens: 7,
    });
  });

  it("rejects a success body over the cumulative byte limit and cancels it", async () => {
    let responseClosed!: () => void;
    const closed = new Promise<void>((resolve) => {
      responseClosed = resolve;
    });
    const origin = await startServer((_req, res) => {
      res.on("close", responseClosed);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.write(new Uint8Array(responseBudget));
      res.write(Uint8Array.of(32));
      // Keep the response open so only explicit cancellation ends the stream.
    });

    await expect(completeJson(inputFor(origin))).rejects.toMatchObject({
      code: "AI_FAILED",
      status: 502,
    });
    await closed;
  });

  it("retains an HTTP error's status and cancels after a bounded preview", async () => {
    let responseClosed!: () => void;
    const closed = new Promise<void>((resolve) => {
      responseClosed = resolve;
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const origin = await startServer((_req, res) => {
      res.on("close", responseClosed);
      res.writeHead(503);
      res.write(encoder.encode("x".repeat(2048)));
      // Keep the error stream open so the preview cap must cancel it.
    });

    await expect(completeJson(inputFor(origin))).rejects.toMatchObject({
      code: "AI_FAILED",
      status: 502,
      message: "AI provider request failed (503)",
    });
    await closed;
    expect(log).toHaveBeenCalledWith(
      "ai provider responded with error:",
      503,
      "x".repeat(300),
    );
  });

  it("rejects a malformed provider JSON envelope as an AI failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const origin = await startServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end("{not-json");
    });

    await expect(completeJson(inputFor(origin))).rejects.toMatchObject({
      code: "AI_FAILED",
      status: 502,
      message: "AI provider returned invalid JSON",
    });
  });

  it("keeps the request deadline active after response headers arrive", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const deadline = new AbortController();
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(deadline.signal);
    const origin = await startServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.write('{"choices":[');
      // Leave the stream open with headers already sent.
    });

    const completion = completeJson(inputFor(origin));
    const result = expect(completion).rejects.toMatchObject({
      code: "AI_FAILED",
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    deadline.abort();
    await result;
    expect(timeout).toHaveBeenCalledWith(60_000);
  });
});
