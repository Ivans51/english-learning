import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { env } from "../../config/env";
import { completeJson } from "../../lib/mistral";
import { postProviderCompletion } from "../../lib/provider-request";

const { lookup } = vi.hoisted(() => ({
  lookup: vi.fn((_host, _options, callback) =>
    callback(null, [{ address: "127.0.0.1", family: 4 }]),
  ),
}));
vi.mock("node:dns", () => ({ lookup }));

describe("provider destination policy", () => {
  let server: Server;
  let origin: string;
  let port: number;
  let requests: Array<{ path?: string; authorization?: string }>;
  const previousOrigins = env.AI_PROVIDER_PRIVATE_ORIGINS;

  beforeEach(async () => {
    requests = [];
    lookup.mockClear();
    env.AI_PROVIDER_PRIVATE_ORIGINS = undefined;
    server = createServer((req, res) => {
      requests.push({
        path: req.url,
        authorization: req.headers.authorization,
      });
      if (req.url === "/redirect/chat/completions") {
        res.writeHead(307, { Location: "/v1/chat/completions" }).end();
        return;
      }
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          choices: [{ message: { content: '{"answer":"test"}' } }],
          usage: { total_tokens: 3 },
        }),
      );
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    port = (server.address() as AddressInfo).port;
    origin = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    env.AI_PROVIDER_PRIVATE_ORIGINS = previousOrigins;
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  });

  it("rejects an unapproved literal before opening a connection", async () => {
    env.AI_PROVIDER_PRIVATE_ORIGINS = "http://127.0.0.1";
    await expect(
      postProviderCompletion(origin, "test-key", "{}"),
    ).rejects.toThrow("address is not allowed");
    expect(requests).toEqual([]);
  });

  it("rejects plaintext HTTP to non-private origins before connecting", async () => {
    await expect(
      postProviderCompletion(
        `http://provider.example:${port}`,
        "test-key",
        "{}",
      ),
    ).rejects.toThrow("must use HTTPS");
    expect(lookup).not.toHaveBeenCalled();
    expect(requests).toEqual([]);
  });

  it("rejects a non-public DNS answer even if that IP is approved as a literal", async () => {
    env.AI_PROVIDER_PRIVATE_ORIGINS = origin;
    await expect(
      postProviderCompletion(
        `https://provider.example:${port}`,
        "test-key",
        "{}",
      ),
    ).rejects.toThrow("address is not allowed");
    expect(lookup).toHaveBeenCalledOnce();
    expect(requests).toEqual([]);
  });

  it.each(["?option=value", "#fragment", "?", "#"])(
    "rejects base URLs with %s before sending",
    async (suffix) => {
      env.AI_PROVIDER_PRIVATE_ORIGINS = origin;
      await expect(
        postProviderCompletion(`${origin}/v1${suffix}`, "test-key", "{}"),
      ).rejects.toThrow("Invalid AI provider base URL");
      expect(requests).toEqual([]);
    },
  );

  it("uses the approved origin and preserves the path, auth and completion", async () => {
    env.AI_PROVIDER_PRIVATE_ORIGINS = origin;
    await expect(
      completeJson({
        provider: {
          baseUrl: `${origin}/v1/`,
          apiKey: "test-key",
          model: "test",
        },
        system: "Return JSON",
        user: "Test completion",
        schema: z.object({ answer: z.string() }),
      }),
    ).resolves.toEqual({ data: { answer: "test" }, tokens: 3 });
    expect(requests).toEqual([
      { path: "/v1/chat/completions", authorization: "Bearer test-key" },
    ]);
  });

  it("returns a redirect response without making another request", async () => {
    env.AI_PROVIDER_PRIVATE_ORIGINS = origin;
    await expect(
      postProviderCompletion(`${origin}/redirect`, "test-key", "{}"),
    ).resolves.toEqual({ status: 307, text: "" });
    expect(requests).toEqual([
      { path: "/redirect/chat/completions", authorization: "Bearer test-key" },
    ]);
  });
});
