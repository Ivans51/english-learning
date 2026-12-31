import * as Sentry from "@sentry/react";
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

/** JSON request helper: `apiFetch` plus `res.json()` with the expected type. */
export async function apiJson<T>(
  path: string,
  token: string | null,
  init: RequestInit = {},
): Promise<T> {
  const res = await apiFetch(path, token, init);
  return (await res.json()) as T;
}

/** JSON-body request helper for POST/PATCH/PUT endpoints. */
export function apiJsonBody<T>(
  path: string,
  token: string | null,
  method: "POST" | "PATCH" | "PUT",
  body: unknown,
): Promise<T> {
  return apiJson<T>(path, token, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
