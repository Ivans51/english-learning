export const API = import.meta.env.VITE_API_URL ?? "";

export interface ApiError extends Error {
  status: number;
  code?: string;
}

async function apiJson(res: Response): Promise<unknown> {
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
  const res = await fetch(`${API}${path}`, { ...init, headers });
  if (!res.ok) {
    const err = new Error(`${res.status} ${res.statusText}`) as ApiError;
    err.status = res.status;
    const body = (await apiJson(res)) as {
      error?: string;
      code?: string;
    } | null;
    err.code = body?.code;
    // Prefer the server's own message ("You already have this word") over the
    // bare status line ("409 Conflict") — that is what reaches the UI.
    if (body?.error) err.message = body.error;
    throw err;
  }
  return res;
}
