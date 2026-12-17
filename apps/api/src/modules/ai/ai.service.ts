import type {
  AiEvaluation,
  ChatStreamEvent,
  CheckMeaningResponse,
  CompleteWordResponse,
  EvaluateExerciseInput,
  ExplanationLanguage,
  Level,
  PracticeChatResponse,
  PracticeSentence,
  RandomTopicResponse,
  StudyDifficulty,
  StudyPack,
  TopicContent,
  TopicDraft,
  TranslateRequest,
  TranslateResponse,
  TranslationDirection,
  WordExplanation,
} from "@english-learning/shared";
import { aiEvaluationSchema, studyPackSchema } from "@english-learning/shared";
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
  chatSystemPrompt,
  completeWordSystemPrompt,
  detectSourceSystemPrompt,
  evaluateExerciseSystemPrompt,
  evaluateSpeechSystemPrompt,
  meaningCheckSystemPrompt,
  practiceChatSystemPrompt,
  randomTopicSystemPrompt,
  studyPackSystemPrompt,
  topicDraftSystemPrompt,
  topicSystemPrompt,
  translateSystemPrompt,
  wordPracticeSentenceSystemPrompt,
  wordSystemPrompt,
} from "./ai.prompts";
import {
  chatReplySchema,
  checkMeaningResponseSchema,
  completeWordResponseSchema,
  detectSourceResponseSchema,
  practiceChatResponseSchema,
  practiceSentenceSchema,
  randomTopicBatchSchema,
  topicContentSchema,
  topicDraftSchema,
  translateResponseSchema,
  wordExplanationSchema,
} from "./ai.schemas";

export type AiAction = "word" | "topic" | "chat" | "practice" | "translate";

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
}): Promise<{ content: TopicContent; source: "server" | "user" }> {
  const provider = await getActiveProviderConfig(input.userId);
  const { data, tokens } = await completeJson({
    system: topicSystemPrompt(input.userLevel),
    user: `Tema: ${input.title} (etiquetado como nivel ${input.topicLevel})`,
    schema: topicContentSchema,
    provider: provider ?? undefined,
  });

  await recordUsage(input.userId, "topic", tokens, provider?.model);
  return { content: data, source: provider ? "user" : "server" };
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

/**
 * Free-form tutor chat. One JSON round-trip (`{ reply, correction }`, see
 * `chatSystemPrompt`) turned into the events the route serialises to SSE: the
 * whole reply as a single `delta`, then the optional `correction`, then `done`.
 * Only the last `AI_CHAT_HISTORY` turns are sent.
 *
 * The reply is not streamed token-by-token on purpose: a partial JSON object
 * can't be validated, and a half-parsed correction is worse than waiting a
 * second for a well-formed one.
 */
export async function* streamChat(input: {
  userId: string;
  level: Level;
  topic?: string | null;
  history: ChatMessage[];
}): AsyncGenerator<ChatStreamEvent> {
  const windowed = input.history.slice(-env.AI_CHAT_HISTORY);
  const provider = await getActiveProviderConfig(input.userId);

  const { data, tokens } = await completeChatJson({
    system: chatSystemPrompt(input.level, input.topic),
    messages: windowed,
    schema: chatReplySchema,
    maxTokens: env.AI_CHAT_MAX_TOKENS,
    // A steady hand: whether to correct this turn should not be a coin flip.
    temperature: 0.3,
    provider: provider ?? undefined,
  });

  yield { type: "delta", text: data.reply };
  yield { type: "correction", correction: data.correction };
  yield { type: "done" };
  await recordUsage(input.userId, "chat", tokens, provider?.model);
}

/**
 * AI-picked random conversation topic. Asks for several candidates in one call
 * and picks one the student has not just seen: small levels make the model
 * repeat a single topic ("Morning routine") far too often, so sampling alone is
 * not enough.
 */
export async function generateRandomTopic(input: {
  userId: string;
  level: Level;
  exclude?: string[];
}): Promise<RandomTopicResponse> {
  const provider = await getActiveProviderConfig(input.userId);
  const exclude = input.exclude ?? [];
  const { data, tokens } = await completeJson({
    system: randomTopicSystemPrompt(input.level, exclude),
    user: `Propón temas NUEVOS y DISTINTOS cada vez (varía el ámbito: viajes, trabajo, tecnología, comida, etc.). Variación: ${Date.now()}`,
    schema: randomTopicBatchSchema,
    temperature: 1.2,
    provider: provider ?? undefined,
  });

  await recordUsage(input.userId, "chat", tokens, provider?.model);
  return { topic: pickTopic(data.topics, exclude) };
}

/**
 * Choose one candidate at random, skipping anything in `exclude`
 * (case-insensitive). Duplicates are collapsed first; when every candidate is
 * excluded the pool falls back to the full list, and then to a neutral topic so
 * the chip is never empty.
 */
function pickTopic(topics: string[], exclude: string[]): string {
  const byLower = new Map<string, string>();
  for (const topic of topics) {
    const clean = topic.trim();
    // Ignore empties and runaway answers; a chip should stay short.
    if (clean && clean.length <= 80) byLower.set(clean.toLowerCase(), clean);
  }
  const unique = [...byLower.values()];
  const seen = new Set(exclude.map((topic) => topic.trim().toLowerCase()));
  const fresh = unique.filter((topic) => !seen.has(topic.toLowerCase()));
  const pool = fresh.length > 0 ? fresh : unique;
  return pool[Math.floor(Math.random() * pool.length)] ?? "Daily life";
}

/** One-call practice pack for the training view (not persisted in Neon). */
export async function generateStudyPack(input: {
  userId: string;
  level: Level;
  term: string;
  translation?: string | null;
  direction: TranslationDirection;
  difficulty?: StudyDifficulty;
}): Promise<StudyPack> {
  const provider = await getActiveProviderConfig(input.userId);
  const { data, tokens } = await completeJson({
    system: studyPackSystemPrompt(
      input.level,
      input.term,
      input.translation,
      input.direction,
      input.difficulty,
    ),
    user: `Genera el paquete de práctica para "${input.term}" con dirección ${input.direction}.`,
    schema: studyPackSchema,
    provider: provider ?? undefined,
  });
  await recordUsage(input.userId, "practice", tokens, provider?.model);
  return data;
}

/** Grade Tabs 1–3 (definition / translation / dictation) into one shape. */
export async function evaluateStudyExercise(
  input: EvaluateExerciseInput & {
    userId: string;
    level: Level;
    term: string;
    knownTranslation?: string | null;
  },
): Promise<AiEvaluation> {
  // Deterministic guardrail: in the translation tab, submitting the source
  // sentence unchanged (wrong language) can never pass — no AI call needed.
  const normalize = (s: string): string =>
    s
      .toLowerCase()
      .replace(/[“”"']/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/[.!?]+$/, "");
  if (
    input.mode === "translation" &&
    input.direction &&
    normalize(input.userAnswer) === normalize(input.promptText)
  ) {
    const toEnglish = input.direction === "es-en";
    const en = input.language === "en";
    return {
      isCorrect: false,
      score: 0,
      explanation: en
        ? toEnglish
          ? "That is still in Spanish — this one needs to be in English. Translate it and try again."
          : "That is still in English — this one needs to be in Spanish. Translate it and try again."
        : toEnglish
          ? "Eso sigue en español: esta frase debe ir en inglés. Tradúcela e inténtalo de nuevo."
          : "Eso sigue en inglés: esta frase debe ir en español. Tradúcela e inténtalo de nuevo.",
    };
  }

  const provider = await getActiveProviderConfig(input.userId);
  const lines = [
    `Palabra: "${input.term}"`,
    ...(input.knownTranslation
      ? [`Traducción conocida: "${input.knownTranslation}"`]
      : []),
    ...(input.direction ? [`Dirección: ${input.direction}`] : []),
    `Referencia / frase: "${input.promptText}"`,
    ...(input.referenceAnswer
      ? [`Respuesta de referencia: "${input.referenceAnswer}"`]
      : []),
    `Respuesta del estudiante: "${input.userAnswer}"`,
  ];
  const { data, tokens } = await completeJson({
    system: evaluateExerciseSystemPrompt(
      input.level,
      input.mode,
      input.language,
      input.difficulty,
      input.direction,
    ),
    user: lines.join("\n"),
    schema: aiEvaluationSchema,
    maxTokens: 300,
    provider: provider ?? undefined,
  });
  await recordUsage(input.userId, "practice", tokens, provider?.model);
  return data;
}

/** Grade Tab 4: expected sentence vs Whisper transcript (Mistral). */
export async function evaluateStudySpeech(input: {
  userId: string;
  level: Level;
  expectedSentence: string;
  transcript: string;
  language?: ExplanationLanguage;
  difficulty?: StudyDifficulty;
}): Promise<AiEvaluation> {
  const provider = await getActiveProviderConfig(input.userId);
  const { data, tokens } = await completeJson({
    system: evaluateSpeechSystemPrompt(
      input.level,
      input.language,
      input.difficulty,
    ),
    user: `Oración esperada: "${input.expectedSentence}"\nLo que se escuchó: "${input.transcript}"`,
    schema: aiEvaluationSchema,
    maxTokens: 300,
    provider: provider ?? undefined,
  });
  await recordUsage(input.userId, "practice", tokens, provider?.model);
  return data;
}

/** Detect whether `text` is English or Spanish (auto mode). */
export async function detectSource(input: {
  userId: string;
  text: string;
}): Promise<"en" | "es"> {
  const provider = await getActiveProviderConfig(input.userId);
  const { data, tokens } = await completeJson({
    system: detectSourceSystemPrompt(),
    user: input.text,
    schema: detectSourceResponseSchema,
    provider: provider ?? undefined,
  });
  await recordUsage(input.userId, "translate", tokens, provider?.model);
  return data.source;
}

/**
 * POST /api/translate. When `source` is "auto", the language is detected
 * first and then held in the translation prompt so the model echoes a stable
 * `detectedSource`. Also returns the English side's phonetic/category so the
 * client can offer "Add to my words".
 */
export async function translateText(input: {
  userId: string;
  level: Level;
  request: TranslateRequest;
  categories?: string[];
}): Promise<TranslateResponse> {
  const detectedSource =
    input.request.source === "auto"
      ? await detectSource({ userId: input.userId, text: input.request.text })
      : input.request.source;

  const provider = await getActiveProviderConfig(input.userId);
  const { data, tokens } = await completeJson({
    system: translateSystemPrompt({
      level: input.level,
      source: detectedSource,
      target: input.request.target,
      categories: input.categories,
    }),
    user: input.request.text,
    schema: translateResponseSchema,
    provider: provider ?? undefined,
  });

  await recordUsage(input.userId, "translate", tokens, provider?.model);
  return { ...data, detectedSource };
}
