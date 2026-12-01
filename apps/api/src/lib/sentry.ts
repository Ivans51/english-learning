import * as Sentry from "@sentry/node";
import { env } from "../config/env";

let initialized = false;

/**
 * Initialize Sentry when `SENTRY_DSN` is set. No-op otherwise so the API
 * keeps booting with zero config (matches the env-gated pattern of the rest
 * of the app).
 */
export function initSentry(): void {
  if (initialized || !env.SENTRY_DSN) return;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment:
      env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV ?? "development",
    tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE,
    beforeSend(event, hint) {
      const err = hint?.originalException;
      // Drop expected business errors (4xx HttpError) — they are not bugs.
      if (err && typeof err === "object" && "status" in err) {
        const status = (err as { status: number }).status;
        if (status >= 400 && status < 500) return null;
      }
      return event;
    },
  });
  initialized = true;
}

export function captureException(
  err: unknown,
  context?: Record<string, unknown>,
): void {
  if (!env.SENTRY_DSN) return;
  Sentry.captureException(err, context ? { extra: context } : undefined);
}

export { Sentry };
