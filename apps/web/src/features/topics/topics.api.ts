import {
  deleteTopicResponseSchema,
  type GenerateTopicInput,
  type Topic,
  topicSchema,
  topicsResponseSchema,
} from "@english-learning/shared";
import { apiJson, apiJsonBody } from "@/lib/api";

/** Titles only — no explanation is generated for the list. */
export async function getTopics(token: string | null): Promise<Topic[]> {
  return apiJson("/api/topics", token, topicsResponseSchema);
}

/**
 * One topic by slug. The server fills in `contentAi` the first time it is
 * requested, so this call can take a few seconds on a cold topic.
 */
export async function getTopic(
  slug: string,
  token: string | null,
): Promise<Topic> {
  return apiJson(`/api/topics/${encodeURIComponent(slug)}`, token, topicSchema);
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
  return apiJsonBody(
    "/api/topics/generate",
    token,
    "POST",
    input,
    topicSchema,
  );
}

/** DELETE /api/topics/:slug — owner-only; 404 for anything else. */
export async function deleteTopic(
  slug: string,
  token: string | null,
): Promise<{ success: boolean }> {
  return apiJson(
    `/api/topics/${encodeURIComponent(slug)}`,
    token,
    deleteTopicResponseSchema,
    { method: "DELETE" },
  );
}
