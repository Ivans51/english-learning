import type { GenerateTopicInput, Topic } from "@english-learning/shared";
import { apiFetch } from "@/lib/api";

/** Titles only — no explanation is generated for the list. */
export async function getTopics(token: string | null): Promise<Topic[]> {
  const res = await apiFetch("/api/topics", token);
  return (await res.json()) as Topic[];
}

/**
 * One topic by slug. The server fills in `contentAi` the first time it is
 * requested, so this call can take a few seconds on a cold topic.
 */
export async function getTopic(
  slug: string,
  token: string | null,
): Promise<Topic> {
  const res = await apiFetch(`/api/topics/${encodeURIComponent(slug)}`, token);
  return (await res.json()) as Topic;
}

/**
 * POST /api/topics/generate — the student types the title, the server drafts
 * the summary/level with the AI and saves it. Slow (one Mistral call), hence a
 * button state.
 */
export async function generateTopic(
  input: GenerateTopicInput,
  token: string | null,
): Promise<Topic> {
  const res = await apiFetch("/api/topics/generate", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return (await res.json()) as Topic;
}

/** DELETE /api/topics/:slug — owner-only; 404 for anything else. */
export async function deleteTopic(
  slug: string,
  token: string | null,
): Promise<{ success: boolean }> {
  const res = await apiFetch(`/api/topics/${encodeURIComponent(slug)}`, token, {
    method: "DELETE",
  });
  return (await res.json()) as { success: boolean };
}
