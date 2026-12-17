import { isIP } from "node:net";
import type { HttpBindings } from "@hono/node-server";
import type { Context, MiddlewareHandler } from "hono";
import { env } from "../config/env";

interface Bucket {
  count: number;
  resetAt: number;
}

interface RateLimitOptions {
  /** Window length in ms. Defaults to RATE_LIMIT_WINDOW_MS env (60000). */
  windowMs?: number;
  /** Max requests per window. Defaults to RATE_LIMIT_MAX env (60). 0 disables. */
  max?: number;
  perAccount?: boolean;
}

function resolveNumber(
  value: string | undefined,
  fallback: number,
  min: number,
): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.trunc(n));
}

function clientAddress(c: Context): string {
  const incoming = (c.env as Partial<HttpBindings> | undefined)?.incoming;
  if (incoming) return incoming.socket.remoteAddress ?? "unknown";

  // Only deployed Vercel Functions receive the platform-owned header.
  if (
    process.env.VERCEL === "1" &&
    (process.env.VERCEL_ENV === "production" ||
      process.env.VERCEL_ENV === "preview")
  ) {
    const ip = c.req.header("x-vercel-forwarded-for");
    if (ip && isIP(ip)) return ip;
  }

  return "unknown";
}

/** Create an AI limiter with the existing address cap and a verified account cap. */
export function aiRateLimit(): MiddlewareHandler {
  return rateLimit({
    windowMs: env.AI_RATE_LIMIT_WINDOW_MS,
    max: env.AI_RATE_LIMIT_MAX,
    perAccount: true,
  });
}

/**
 * Simple in-memory fixed-window rate limiter keyed by client IP.
 *
 * Limits are configurable via env (RATE_LIMIT_WINDOW_MS, RATE_LIMIT_MAX) or
 * per-call options; per-call options take precedence. Set RATE_LIMIT_MAX=0
 * (or pass max: 0) to disable limiting entirely.
 *
 * Good enough for a single-instance dev/preview deployment. For multi-instance
 * production, replace with a Redis-backed limiter (e.g. hono-rate-limiter).
 */
export function rateLimit(options: RateLimitOptions = {}): MiddlewareHandler {
  const windowMs = resolveNumber(
    options.windowMs !== undefined
      ? String(options.windowMs)
      : process.env.RATE_LIMIT_WINDOW_MS,
    60_000,
    1000,
  );
  const max = resolveNumber(
    options.max !== undefined
      ? String(options.max)
      : process.env.RATE_LIMIT_MAX,
    60,
    0,
  );

  // Disabled.
  if (max <= 0) {
    return async (_c, next) => {
      await next();
    };
  }

  const buckets = new Map<string, Bucket>();

  function take(key: string, now: number): Bucket {
    let bucket = buckets.get(key);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    return bucket;
  }

  return async (c, next) => {
    const now = Date.now();
    let bucket = take(`ip:${clientAddress(c)}`, now);
    // requireAuth sets this from Clerk before the mounted AI routes run.
    const accountId: string | undefined = options.perAccount
      ? c.get("clerkUserId")
      : undefined;

    if (accountId && bucket.count <= max) {
      const accountBucket = take(`account:${accountId}`, now);
      if (
        accountBucket.count > bucket.count ||
        (accountBucket.count === bucket.count &&
          accountBucket.resetAt > bucket.resetAt)
      ) {
        bucket = accountBucket;
      }
    }

    c.header("X-RateLimit-Limit", String(max));
    c.header("X-RateLimit-Remaining", String(Math.max(0, max - bucket.count)));
    c.header("X-RateLimit-Reset", String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > max) {
      return c.json({ error: "Too many requests", code: "RATE_LIMITED" }, 429);
    }
    await next();
  };
}
