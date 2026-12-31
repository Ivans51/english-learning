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

interface CapturedRequest {
  body: {
    model?: string;
    response_format?: { type?: string };
    messages?: Array<{ role?: string; content?: string }>;
  };
}

async function startProvider(
  responses: Array<{
    status?: number;
    content: string;
    tokens?: number;
  }>,
): Promise<{ origin: string; requests: CapturedRequest[] }> {
  const requests: CapturedRequest[] = [];
  let index = 0;
  server = createServer((req: IncomingMessage, res: ServerResponse) => {
    let raw = "";
    req.on("data", (chunk: Buffer) => {
      raw += chunk.toString("utf8");
    });
    req.on("end", () => {
      requests.push({ body: JSON.parse(raw) as CapturedRequest["body"] });
      const next = responses[Math.min(index, responses.length - 1)];
      index += 1;
      const status = next.status ?? 200;
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          choices: [{ message: { content: next.content } }],
          usage: { total_tokens: next.tokens ?? 0 },
        }),
      );
    });
  });
  await new Promise<void>((resolve) =>
    server?.listen(0, "127.0.0.1", () => resolve()),
  );
  const { port } = server.address() as AddressInfo;
  const origin = `http://127.0.0.1:${port}`;
  env.AI_PROVIDER_PRIVATE_ORIGINS = origin;
  return { origin, requests };
}

function inputFor(origin: string) {
  return {
    system: "Return JSON.",
    user: "PRIVATE USER TEXT",
    schema: z.object({ example: z.string() }),
    provider: {
      baseUrl: `${origin}/v1`,
      apiKey: "test-key",
      model: "test-model",
    },
  };
}

describe("completeJson repair retry", () => {
  it("returns a valid first call without a repair call", async () => {
    const { origin, requests } = await startProvider([
      { content: '{"example":"ok"}', tokens: 5 },
    ]);
    await expect(completeJson(inputFor(origin))).resolves.toEqual({
      data: { example: "ok" },
      tokens: 5,
    });
    expect(requests).toHaveLength(1);
  });

  it("repairs an invalid first response and aggregates tokens", async () => {
    const { origin, requests } = await startProvider([
      { content: '{"example":42}', tokens: 7 },
      { content: '{"example":"fixed"}', tokens: 11 },
    ]);
    await expect(completeJson(inputFor(origin))).resolves.toEqual({
      data: { example: "fixed" },
      tokens: 18,
    });
    expect(requests).toHaveLength(2);
    expect(requests[0]?.body.response_format).toEqual({ type: "json_object" });
    expect(requests[1]?.body.response_format).toEqual({ type: "json_object" });
    const repairMessages = requests[1]?.body.messages ?? [];
    expect(repairMessages).toHaveLength(4);
    expect(repairMessages[0]?.role).toBe("system");
    expect(repairMessages[2]).toMatchObject({
      role: "assistant",
      content: '{"example":42}',
    });
    expect(repairMessages[3]?.role).toBe("user");
    expect(repairMessages[3]?.content).toContain("Validation errors:");
    expect(repairMessages[3]?.content).toContain("corrected JSON only");
  });

  it("throws AI_FAILED after exactly two invalid responses", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { origin, requests } = await startProvider([
      { content: '{"example":42}' },
      { content: '{"example":false}' },
    ]);
    const error = await completeJson(inputFor(origin)).catch((err) => err);
    expect(error).toMatchObject({
      status: 502,
      code: "AI_FAILED",
      message: "AI response did not match the expected shape",
    });
    expect(requests).toHaveLength(2);
    expect(String(error.message)).not.toContain("PRIVATE USER TEXT");
    expect(String(error.message)).not.toContain('"example":false');
    expect(log).toHaveBeenCalled();
  });

  it("does not repair a provider transport/HTTP error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { origin, requests } = await startProvider([
      { status: 503, content: "unavailable" },
    ]);
    await expect(completeJson(inputFor(origin))).rejects.toMatchObject({
      status: 502,
      code: "AI_FAILED",
      message: "AI provider request failed (503)",
    });
    expect(requests).toHaveLength(1);
  });

  it("uses a small Zod schema for repair validation", async () => {
    const { origin, requests } = await startProvider([
      { content: '{"answer":"wrong-type","extra":true}', tokens: 2 },
      { content: '{"answer":"ok"}', tokens: 3 },
    ]);
    const result = await completeJson({
      ...inputFor(origin),
      schema: z.object({ answer: z.enum(["ok", "yes"]) }),
    });
    expect(result).toEqual({ data: { answer: "ok" }, tokens: 5 });
    expect(requests).toHaveLength(2);
  });
});
