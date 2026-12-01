import type { Topic } from "@english-learning/shared";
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
