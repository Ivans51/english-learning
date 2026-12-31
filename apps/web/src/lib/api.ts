import * as Sentry from "@sentry/react";
import type { z } from "zod";

export const API = import.meta.env.VITE_API_URL ?? "";

export interface ApiError extends Error {
  status: number;
  code?: string;
}

async function readJsonBody(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

function invalidResponseError(
  path: string,
  status: number,
  detail: string,
): ApiError {
  const err = new Error(
    `Invalid response from ${path}: ${detail}`,
  ) as ApiError;
  err.status = status;
  err.code = "INVALID_RESPONSE";
  return err;
}

/** Generic JSON fetch client: adds the auth token and normalizes errors to ApiError. */
export async function apiFetch(
  path: string,
  token: string | null,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { ...init, headers });
  } catch (err) {
    Sentry.captureException(err, {
      extra: { path, method: init.method ?? "GET" },
    });
    throw err;
  }
  if (!res.ok) {
    const err = new Error(`${res.status} ${res.statusText}`) as ApiError;
    err.status = res.status;
    const body = (await readJsonBody(res)) as {
      error?: string;
      code?: string;
    } | null;
    err.code = body?.code;
    // Prefer the server's own message ("You already have this word") over the
    // bare status line ("409 Conflict") — that is what reaches the UI.
    if (body?.error) err.message = body.error;
    if (res.status >= 500) {
      Sentry.captureException(err, {
        extra: { path, status: res.status, code: err.code },
      });
    }
    throw err;
  }
  return res;
}

/**
 * Validated JSON request helper: runs the response through a Zod schema and
 * throws a clear ApiError (`INVALID_RESPONSE`) when the payload does not match.
 */
export async function apiJson<T>(
  path: string,
  token: string | null,
  schema: z.ZodType<T>,
  init: RequestInit = {},
): Promise<T> {
  const res = await apiFetch(path, token, init);
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    const err = invalidResponseError(
      path,
      res.status,
      "response is not valid JSON",
    );
    Sentry.captureException(err, { extra: { path, status: res.status } });
    throw err;
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const issues = parsed.error.issues;
    const shown = issues
      .slice(0, 3)
      .map(
        (issue) =>
          `${issue.path.length > 0 ? issue.path.join(".") : "(root)"}: ${issue.message}`,
      )
      .join("; ");
    const detail =
      issues.length > 3 ? `${shown} (+${issues.length - 3} more)` : shown;
    const err = invalidResponseError(path, res.status, detail);
    Sentry.captureException(err, {
      extra: { path, status: res.status, issues: parsed.error.issues },
    });
    throw err;
  }
  return parsed.data;
}

/** JSON-body request helper for POST/PATCH/PUT endpoints, with schema validation. */
export function apiJsonBody<T>(
  path: string,
  token: string | null,
  method: "POST" | "PATCH" | "PUT",
  body: unknown,
  schema: z.ZodType<T>,
): Promise<T> {
  return apiJson(path, token, schema, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
