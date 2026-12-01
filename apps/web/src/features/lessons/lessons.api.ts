import type { Lesson } from "@english-learning/shared";
import { apiFetch } from "@/lib/api";

export async function getLessons(token: string | null): Promise<Lesson[]> {
  const res = await apiFetch("/api/lessons", token);
  return (await res.json()) as Lesson[];
}

export async function submitAnswer(
  lessonId: string,
  answer: string,
  token: string | null,
) {
  const res = await apiFetch("/api/progress", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lessonId, answer }),
  });
  return (await res.json()) as { ok: boolean; nextLesson: Lesson | null };
}
