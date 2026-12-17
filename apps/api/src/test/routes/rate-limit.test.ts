import { once } from "node:events";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthEnv } from "../../middlewares/auth.middleware";
import { rateLimit } from "../../middlewares/rate-limit";

afterEach(() => vi.unstubAllEnvs());

describe("rate limit identity", () => {
  it("uses the actual socket peer on the direct Node listener", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    const app = new Hono();
    app.get("/health", rateLimit({ max: 1 }), (c) => c.text("ok"));
    const server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 0 });
    try {
      await once(server, "listening");
      const address = server.address();
      if (!address || typeof address === "string")
        throw new Error("No TCP port");
      const url = `http://127.0.0.1:${address.port}/health`;
      const response = await fetch(url);
      expect(await response.text()).toBe("ok");

      const limited = await fetch(url, {
        headers: {
          "X-Forwarded-For": "192.0.2.1",
          "X-Real-IP": "192.0.2.2",
          "X-Vercel-Forwarded-For": "192.0.2.3",
        },
      });
      expect(limited.status).toBe(429);
      expect(limited.headers.get("X-RateLimit-Remaining")).toBe("0");
      expect(await limited.json()).toEqual({
        error: "Too many requests",
        code: "RATE_LIMITED",
      });
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it("keeps the AI account allowance when the platform address changes", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "production");
    const app = new Hono<AuthEnv>();
    let account = "user_one";
    app.use("*", async (c, next) => {
      // Stand in for requireAuth; the identity is set by middleware.
      c.set("clerkUserId", account);
      await next();
    });
    app.get("/ai", rateLimit({ max: 1, perAccount: true }), (c) =>
      c.text("ok"),
    );
    const request = (ip: string) =>
      app.request("/ai", { headers: { "X-Vercel-Forwarded-For": ip } });

    expect((await request("192.0.2.1")).status).toBe(200);
    expect((await request("2001:db8::1")).status).toBe(429);
    account = "user_two";
    expect((await request("192.0.2.2")).status).toBe(200);
    account = "user_three";
    expect((await request("192.0.2.1")).status).toBe(429);
  });

  it("uses a shared bucket when no trusted address is available", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "development");
    const app = new Hono();
    app.get("/", rateLimit({ max: 1 }), (c) => c.text("ok"));

    expect((await app.request("/")).status).toBe(200);
    const response = await app.request("/", {
      headers: { "X-Vercel-Forwarded-For": "192.0.2.1" },
    });
    expect(response.status).toBe(429);
  });
});
