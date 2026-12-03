import type {
  Level,
  PracticeChatResponse,
  PracticeSentence,
  TopicContent,
  WordExplanation,
} from "@english-learning/shared";
import { and, count, eq, gte } from "drizzle-orm";
import { env } from "../../config/env";
import { getDb } from "../../db";
import { aiUsageLogs } from "../../db/schema";
import { quotaExceededError } from "../../lib/errors";
import {
  type ChatMessage,
  completeChatJson,
  completeJson,
  MISTRAL_MODEL,
} from "../../lib/mistral";
import { captureException } from "../../lib/sentry";
import {
  practiceChatSystemPrompt,
  practiceSentenceSystemPrompt,
  topicSystemPrompt,
  wordPracticeSentenceSystemPrompt,
  wordSystemPrompt,
} from "./ai.prompts";
import {
  practiceChatResponseSchema,
  practiceSentenceSchema,
  topicContentSchema,
  wordExplanationSchema,
} from "./ai.schemas";

export type AiAction = "word" | "topic" | "chat" | "practice";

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
 * Chat-specific free-tier guard (PER-107): the practice chat is capped
 * separately from generations so a chatty student can't burn the whole daily
 * budget. Counts only `action = 'chat'` rows for today.
 */
export async function assertChatQuota(userId: string): Promise<void> {
  const [row] = await getDb()
    .select({ value: count() })
    .from(aiUsageLogs)
    .where(
      and(
        eq(aiUsageLogs.userId, userId),
        eq(aiUsageLogs.action, "chat"),
        gte(aiUsageLogs.createdAt, startOfLocalDay()),
      ),
    );

  if ((row?.value ?? 0) >= env.AI_CHAT_DAILY_LIMIT) throw quotaExceededError();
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

  const parts = [`Word or expression: ${input.term}`];
  if (input.translation) parts.push(`Known translation: ${input.translation}`);
  if (input.category) parts.push(`Category: ${input.category}`);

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

/**
 * Per-word practice chat (PER-107). Sends the system prompt plus only the last
 * `AI_CHAT_HISTORY` turns, caps the reply at `AI_CHAT_MAX_TOKENS`, and returns
 * `{ reply, passedValidation }` for the UI to render and to mark mastery.
 */
export async function practiceChat(input: {
  userId: string;
  level: Level;
  term: string;
  translation?: string | null;
  history: ChatMessage[];
}): Promise<PracticeChatResponse> {
  await assertChatQuota(input.userId);

  const windowed = input.history.slice(-env.AI_CHAT_HISTORY);

  const { data, tokens } = await completeChatJson({
    system: practiceChatSystemPrompt(
      input.level,
      input.term,
      input.translation,
    ),
    messages: windowed,
    schema: practiceChatResponseSchema,
    maxTokens: env.AI_CHAT_MAX_TOKENS,
  });

  await recordUsage(input.userId, "chat", tokens);
  return data;
}

/**
 * Random practice sentence for the dictation exercise (Mistral, JSON mode).
 * Uses the shared generation quota (`AI_DAILY_LIMIT`).
 */
export async function generatePracticeSentence(input: {
  userId: string;
  level: Level;
}): Promise<PracticeSentence> {
  await assertDailyQuota(input.userId);

  const { data, tokens } = await completeJson({
    system: practiceSentenceSystemPrompt(input.level),
    user: `Genera una oración aleatoria nueva. Seed: ${Date.now()}`,
    schema: practiceSentenceSchema,
  });

  await recordUsage(input.userId, "practice", tokens);
  return data;
}

/**
 * Random example sentence that uses a specific word/expression (Mistral).
 * Used by the study panel to seed the practice exercise with the target word.
 */
export async function generateWordPracticeSentence(input: {
  userId: string;
  level: Level;
  term: string;
  translation?: string | null;
}): Promise<PracticeSentence> {
  await assertDailyQuota(input.userId);

  const { data, tokens } = await completeJson({
    system: wordPracticeSentenceSystemPrompt(
      input.level,
      input.term,
      input.translation,
    ),
    user: `Genera una oración de ejemplo que contenga "${input.term}". Seed: ${Date.now()}`,
    schema: practiceSentenceSchema,
  });

  await recordUsage(input.userId, "practice", tokens);
  return data;
}
