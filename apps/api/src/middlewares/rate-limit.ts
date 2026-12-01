import type { MiddlewareHandler } from "hono";

interface Bucket {
  count: number;
  resetAt: number;
}

interface RateLimitOptions {
  /** Window length in ms. Defaults to RATE_LIMIT_WINDOW_MS env (60000). */
  windowMs?: number;
  /** Max requests per window. Defaults to RATE_LIMIT_MAX env (60). 0 disables. */
  max?: number;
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

  return async (c, next) => {
    const ip =
      c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
      c.req.header("x-real-ip") ||
      "unknown";

    const now = Date.now();
    let bucket = buckets.get(ip);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(ip, bucket);
    }
    bucket.count += 1;

    c.header("X-RateLimit-Limit", String(max));
    c.header("X-RateLimit-Remaining", String(Math.max(0, max - bucket.count)));
    c.header("X-RateLimit-Reset", String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > max) {
      return c.json({ error: "Too many requests", code: "RATE_LIMITED" }, 429);
    }
    await next();
  };
}
