import type {
  Level,
  TopicContent,
  WordExplanation,
} from "@english-learning/shared";
import { and, count, eq, gte } from "drizzle-orm";
import { env } from "../../config/env";
import { getDb } from "../../db";
import { aiUsageLogs } from "../../db/schema";
import { quotaExceededError } from "../../lib/errors";
import { completeJson, MISTRAL_MODEL } from "../../lib/mistral";
import { captureException } from "../../lib/sentry";
import { topicSystemPrompt, wordSystemPrompt } from "./ai.prompts";
import { topicContentSchema, wordExplanationSchema } from "./ai.schemas";

export type AiAction = "word" | "topic";

const startOfLocalDay = () => {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  return day;
};

/**
 * Free-tier guard: the Mistral plan has daily limits, so a per-user counter in
 * `ai_usage_logs` caps new generations (`AI_DAILY_LIMIT`, default 10/day).
 * Cache hits never reach this — they don't call Mistral at all.
 */
export async function assertDailyQuota(userId: string): Promise<void> {
  const [row] = await getDb()
    .select({ value: count() })
    .from(aiUsageLogs)
    .where(
      and(
        eq(aiUsageLogs.userId, userId),
        gte(aiUsageLogs.createdAt, startOfLocalDay()),
      ),
    );

  if ((row?.value ?? 0) >= env.AI_DAILY_LIMIT) throw quotaExceededError();
}

/**
 * Counts a *successful* generation. Failures are logged, never thrown: a
 * successful explanation must not be lost because the usage row wouldn't insert.
 */
async function recordUsage(
  userId: string,
  action: AiAction,
  tokens?: number,
): Promise<void> {
  try {
    await getDb()
      .insert(aiUsageLogs)
      .values({
        userId,
        action,
        model: MISTRAL_MODEL,
        tokensUsed: tokens ?? null,
      });
  } catch (err) {
    captureException(err, { stage: "ai.recordUsage" });
    console.error("failed to record ai usage:", err);
  }
}

export async function generateWordExplanation(input: {
  userId: string;
  term: string;
  translation?: string | null;
  category?: string | null;
  level: Level;
}): Promise<WordExplanation> {
  await assertDailyQuota(input.userId);

  const parts = [`Palabra o expresión: ${input.term}`];
  if (input.translation)
    parts.push(`Traducción conocida: ${input.translation}`);
  if (input.category) parts.push(`Categoría: ${input.category}`);

  const { data, tokens } = await completeJson({
    system: wordSystemPrompt(input.level),
    user: parts.join("\n"),
    schema: wordExplanationSchema,
  });

  await recordUsage(input.userId, "word", tokens);
  return data;
}

export async function generateTopicExplanation(input: {
  userId: string;
  title: string;
  topicLevel: Level;
  userLevel: Level;
}): Promise<TopicContent> {
  await assertDailyQuota(input.userId);

  const { data, tokens } = await completeJson({
    system: topicSystemPrompt(input.userLevel),
    user: `Tema: ${input.title} (etiquetado como nivel ${input.topicLevel})`,
    schema: topicContentSchema,
  });

  await recordUsage(input.userId, "topic", tokens);
  return data;
}
