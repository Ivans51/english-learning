/**
 * Errors that already know how to be rendered.
 *
 * Routes and services `throw new HttpError(...)`; the single `app.onError` in
 * `index.ts` turns it into the house response shape `{ error, code }`.
 */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

/** Thrown by `getDb()` when `DATABASE_URL` is missing — the API keeps booting. */
export const noDbError = () =>
  new HttpError(503, "NO_DB", "DATABASE_URL not configured");

/** Thrown when an AI action runs and the user has no active custom provider. */
export const noAiProviderError = () =>
  new HttpError(412, "NO_AI_PROVIDER", "No active AI provider configured");

/** Thrown when a Cloudflare Workers AI call is attempted without credentials. */
export const cloudflareNotConfiguredError = () =>
  new HttpError(
    503,
    "CLOUDFLARE_NOT_CONFIGURED",
    "Cloudflare Workers AI not configured",
  );

/** The AI provider answered but the call or its JSON failed — never cached. */
export const aiFailedError = (message = "AI generation failed") =>
  new HttpError(502, "AI_FAILED", message);
