import type { Lesson, SubmitAnswer } from "@english-learning/shared";

export const API = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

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

export async function apiFetch(
  path: string,
  token: string | null,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${API}${path}`, { ...init, headers });
  if (!res.ok) {
    const err = new Error(`${res.status} ${res.statusText}`) as ApiError;
    err.status = res.status;
    const body = (await apiJson(res)) as { code?: string } | null;
    err.code = body?.code;
    throw err;
  }
  return res;
}

export async function getLessons(token: string | null): Promise<Lesson[]> {
  const res = await apiFetch("/api/lessons", token);
  return (await res.json()) as Lesson[];
}

export async function submitAnswer(lessonId: string, answer: string, token: string | null) {
  const res = await apiFetch("/api/progress", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lessonId, answer }),
  });
  return (await res.json()) as { ok: boolean; nextLesson: Lesson | null };
}

export async function getProfile(token: string | null): Promise<{ clerkUserId: string; streak: number }> {
  const res = await apiFetch("/api/profile", token);
  return (await res.json()) as { clerkUserId: string; streak: number };
}