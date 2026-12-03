import type {
  CheckMeaningResponse,
  CompleteWordResponse,
  Level,
  PracticeChatResponse,
  PracticeSentence,
  TopicContent,
  TopicDraft,
  WordExplanation,
} from "@english-learning/shared";
import { env } from "../../config/env";
import { getDb } from "../../db";
import { aiUsageLogs } from "../../db/schema";
import {
  type ChatMessage,
  completeChatJson,
  completeJson,
  MISTRAL_MODEL,
} from "../../lib/mistral";
import { captureException } from "../../lib/sentry";
import { getActiveProviderConfig } from "../providers/providers.service";
import {
  completeWordSystemPrompt,
  meaningCheckSystemPrompt,
  practiceChatSystemPrompt,
  topicDraftSystemPrompt,
  topicSystemPrompt,
  wordPracticeSentenceSystemPrompt,
  wordSystemPrompt,
} from "./ai.prompts";
import {
  checkMeaningResponseSchema,
  completeWordResponseSchema,
  practiceChatResponseSchema,
  practiceSentenceSchema,
  topicContentSchema,
  topicDraftSchema,
  wordExplanationSchema,
} from "./ai.schemas";

export type AiAction = "word" | "topic" | "chat" | "practice";

/**
 * Counts a *successful* generation. Failures are logged, never thrown: a
 * successful explanation must not be lost because the usage row wouldn't insert.
 */
async function recordUsage(
  userId: string,
  action: AiAction,
  tokens?: number,
  model: string = MISTRAL_MODEL,
): Promise<void> {
  try {
    await getDb()
      .insert(aiUsageLogs)
      .values({
        userId,
        action,
        model,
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
  const parts = [`Word or expression: ${input.term}`];
  if (input.translation) parts.push(`Known translation: ${input.translation}`);
  if (input.category) parts.push(`Category: ${input.category}`);

  const provider = await getActiveProviderConfig(input.userId);
  const { data, tokens } = await completeJson({
    system: wordSystemPrompt(input.level),
    user: parts.join("\n"),
    schema: wordExplanationSchema,
    provider: provider ?? undefined,
  });

  await recordUsage(input.userId, "word", tokens, provider?.model);
  return data;
}

export async function generateTopicExplanation(input: {
  userId: string;
  title: string;
  topicLevel: Level;
  userLevel: Level;
}): Promise<TopicContent> {
  const provider = await getActiveProviderConfig(input.userId);
  const { data, tokens } = await completeJson({
    system: topicSystemPrompt(input.userLevel),
    user: `Tema: ${input.title} (etiquetado como nivel ${input.topicLevel})`,
    schema: topicContentSchema,
    provider: provider ?? undefined,
  });

  await recordUsage(input.userId, "topic", tokens, provider?.model);
  return data;
}

/**
 * Drafts the summary + level for a topic the student asked for by title. The
 * title is never invented here — it comes from the request. Nothing is written
 * by this function: the caller inserts the row.
 */
export async function generateTopicDraft(input: {
  userId: string;
  title: string;
  userLevel: Level;
}): Promise<TopicDraft> {
  const provider = await getActiveProviderConfig(input.userId);
  const { data, tokens } = await completeJson({
    system: topicDraftSystemPrompt(input.userLevel),
    user: `Tema: ${input.title}`,
    schema: topicDraftSchema,
    provider: provider ?? undefined,
  });

  await recordUsage(input.userId, "topic", tokens, provider?.model);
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
  const windowed = input.history.slice(-env.AI_CHAT_HISTORY);

  const provider = await getActiveProviderConfig(input.userId);
  const { data, tokens } = await completeChatJson({
    system: practiceChatSystemPrompt(
      input.level,
      input.term,
      input.translation,
    ),
    messages: windowed,
    schema: practiceChatResponseSchema,
    maxTokens: env.AI_CHAT_MAX_TOKENS,
    provider: provider ?? undefined,
  });

  await recordUsage(input.userId, "chat", tokens, provider?.model);
  return data;
}

/**
 * AI-complete a word's translation + phonetic for the register dialog.
 */
export async function completeWord(input: {
  userId: string;
  level: Level;
  term: string;
  categories?: string[];
}): Promise<CompleteWordResponse> {
  const provider = await getActiveProviderConfig(input.userId);
  const { data, tokens } = await completeJson({
    system: completeWordSystemPrompt(input.level, input.categories),
    user: `Completa la ficha de: "${input.term}"`,
    schema: completeWordResponseSchema,
    provider: provider ?? undefined,
  });

  // Guard: a phrasal verb must never be filed under "Essential verbs".
  if (data.explanation.partOfSpeech.toLowerCase().includes("phrasal")) {
    data.category = "Phrasal verbs";
  }

  await recordUsage(input.userId, "practice", tokens, provider?.model);
  return data;
}

/**
 * AI-grade a typed "what does this word mean?" answer (Phase A — meaning check).
 */
export async function validateMeaning(input: {
  userId: string;
  level: Level;
  term: string;
  expected: string;
  actual: string;
}): Promise<CheckMeaningResponse> {
  const provider = await getActiveProviderConfig(input.userId);
  const { data, tokens } = await completeJson({
    system: meaningCheckSystemPrompt(input.level),
    user: `Palabra: "${input.term}"\nSignificado de referencia: "${input.expected}"\nRespuesta del estudiante: "${input.actual}"`,
    schema: checkMeaningResponseSchema,
    provider: provider ?? undefined,
  });

  await recordUsage(input.userId, "practice", tokens, provider?.model);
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
  const provider = await getActiveProviderConfig(input.userId);
  const { data, tokens } = await completeJson({
    system: wordPracticeSentenceSystemPrompt(
      input.level,
      input.term,
      input.translation,
    ),
    user: `Genera una oración de ejemplo NUEVA y DISTINTA cada vez que contenga "${input.term}" (varía el escenario, el vocabulario y el inicio; no repitas oraciones anteriores). Variación: ${Date.now()}`,
    schema: practiceSentenceSchema,
    temperature: 1.1,
    provider: provider ?? undefined,
  });

  await recordUsage(input.userId, "practice", tokens, provider?.model);
  return data;
}
