import { Mistral } from "@mistralai/mistralai";
import type { z } from "zod";
import { env } from "../config/env";
import { aiFailedError, aiNotConfiguredError } from "./errors";
import { captureException } from "./sentry";

/**
 * Adapter for the AI backend — the only file that talks to a model.
 *
 * Two backends are supported:
 *  - The server's Mistral key (default, used when a user has no provider).
 *  - A user-configured, OpenAI-compatible endpoint (`provider`), which takes
 *    precedence when present.
 *
 * JSON mode (`response_format: { type: "json_object" }`) guarantees the model
 * answers with JSON, never prose; the caller's Zod schema then guarantees the
 * shape of that JSON before anything is written to Neon.
 */
export const MISTRAL_MODEL = "mistral-small-latest";

/** A user-configured OpenAI-compatible provider. */
export interface AiProviderConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

let client: Mistral | null = null;

/** Lazily built so importing the API never requires a key. */
export function getMistral(): Mistral {
  if (!env.MISTRAL_API_KEY) throw aiNotConfiguredError();
  client ??= new Mistral({ apiKey: env.MISTRAL_API_KEY });
  return client;
}

export interface JsonCompletion<T> {
  data: T;
  /** Total tokens reported by the model, for `ai_usage_logs`. */
  tokens?: number;
}

export interface CompleteJsonInput<T> {
  /** Spanish teacher prompt; must spell out every JSON key (JSON mode needs it). */
  system: string;
  user: string;
  schema: z.ZodType<T>;
  /** Sampling temperature (0–2). Defaults to the provider's own default. */
  temperature?: number;
  /** Hard cap on the reply length; omit to use the model/provider default. */
  maxTokens?: number;
  /** When set, used instead of the server's Mistral key. */
  provider?: AiProviderConfig;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface CompleteChatJsonInput<T> {
  /** Spanish teacher prompt; must spell out every JSON key (JSON mode needs it). */
  system: string;
  /** Conversation so far, oldest first. Callers cap this (e.g. last 6). */
  messages: ChatMessage[];
  schema: z.ZodType<T>;
  /** Hard cap on the reply length. Defaults to 250 (short, cheap turns). */
  maxTokens?: number;
  /** When set, used instead of the server's Mistral key. */
  provider?: AiProviderConfig;
}

interface RawCompletion {
  content?: string;
  tokens?: number;
}

/** Call the server's Mistral key (JSON mode). */
async function callMistral(
  system: string,
  messages: ChatMessage[],
  maxTokens?: number,
  temperature?: number,
): Promise<RawCompletion> {
  try {
    const response = await getMistral().chat.complete({
      model: MISTRAL_MODEL,
      responseFormat: { type: "json_object" },
      ...(maxTokens ? { maxTokens } : {}),
      ...(temperature !== undefined ? { temperature } : {}),
      messages: [
        { role: "system", content: system },
        ...messages.map((m) => ({ role: m.role, content: m.content })),
      ],
    });

    const message = response.choices?.[0]?.message?.content;
    return {
      content: typeof message === "string" ? message : undefined,
      tokens: response.usage?.totalTokens,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "HttpError") throw err; // AI_NOT_CONFIGURED
    captureException(err, {
      stage: "mistral.chat.complete",
      model: MISTRAL_MODEL,
    });
    console.error("mistral.chat.complete failed:", err);
    throw aiFailedError("Mistral request failed");
  }
}

/** Call a user-configured OpenAI-compatible endpoint (JSON mode). */
async function callOpenAICompatible(
  provider: AiProviderConfig,
  system: string,
  messages: ChatMessage[],
  maxTokens?: number,
  temperature?: number,
): Promise<RawCompletion> {
  const url = `${provider.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const body: Record<string, unknown> = {
    model: provider.model,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      ...messages.map((m) => ({ role: m.role, content: m.content })),
    ],
  };
  if (maxTokens) body.max_tokens = maxTokens;
  if (temperature !== undefined) body.temperature = temperature;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    captureException(err, {
      stage: "provider.fetch",
      baseUrl: provider.baseUrl,
      model: provider.model,
    });
    console.error("ai provider request failed:", err);
    throw aiFailedError("AI provider request failed");
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    captureException(new Error(`AI provider responded ${res.status}`), {
      stage: "provider.http",
      status: res.status,
      preview: detail.slice(0, 300),
    });
    console.error(
      "ai provider responded with error:",
      res.status,
      detail.slice(0, 300),
    );
    throw aiFailedError(`AI provider request failed (${res.status})`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: unknown } }>;
    usage?: { total_tokens?: number };
  };
  const content = json.choices?.[0]?.message?.content;
  return {
    content: typeof content === "string" ? content : undefined,
    tokens: json.usage?.total_tokens,
  };
}

/** Parse the model's JSON and validate it against the caller's schema. */
function parseAndValidate<T>(
  content: string | undefined,
  schema: z.ZodType<T>,
  stage: string,
): T {
  if (!content) throw aiFailedError("AI returned an empty response");

  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch {
    captureException(new Error("AI returned invalid JSON"), {
      stage: `${stage}.parse`,
      preview: content.slice(0, 500),
    });
    console.error("ai response was not JSON:", content.slice(0, 500));
    throw aiFailedError("AI returned invalid JSON");
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    captureException(new Error("AI response failed schema validation"), {
      stage: `${stage}.schema`,
      issues: parsed.error.issues,
    });
    console.error("AI response failed schema validation:", parsed.error.issues);
    throw aiFailedError("AI response did not match the expected shape");
  }

  return parsed.data;
}

export async function completeJson<T>(
  input: CompleteJsonInput<T>,
): Promise<JsonCompletion<T>> {
  const messages: ChatMessage[] = [{ role: "user", content: input.user }];
  const { content, tokens } = input.provider
    ? await callOpenAICompatible(
        input.provider,
        input.system,
        messages,
        input.maxTokens,
        input.temperature,
      )
    : await callMistral(
        input.system,
        messages,
        input.maxTokens,
        input.temperature,
      );

  const data = parseAndValidate(content, input.schema, "ai.json");
  return { data, tokens };
}

/**
 * Multi-turn sibling of `completeJson` for the practice chat (PER-107).
 *
 * Same JSON-mode + Zod guarantees, but takes the running conversation and a
 * `maxTokens` cap so a turn stays short and cheap. The caller is responsible
 * for windowing `messages` (we send only the last few turns).
 */
export async function completeChatJson<T>(
  input: CompleteChatJsonInput<T>,
): Promise<JsonCompletion<T>> {
  const maxTokens = input.maxTokens ?? 250;
  const { content, tokens } = input.provider
    ? await callOpenAICompatible(
        input.provider,
        input.system,
        input.messages,
        maxTokens,
      )
    : await callMistral(input.system, input.messages, maxTokens);

  const data = parseAndValidate(content, input.schema, "ai.chat");
  return { data, tokens };
}

// ─── Streaming (free-form tutor chat) ────────────────────────────────────────

/** One streamed piece: either a text delta or a final token count. */
export type ChatStreamChunk =
  | { type: "delta"; text: string }
  | { type: "usage"; tokens?: number };

export interface StreamChatInput {
  /** Plain-text teacher prompt (NOT JSON mode — the reply streams as prose). */
  system: string;
  /** Conversation so far, oldest first. Callers cap this (e.g. last 6). */
  messages: ChatMessage[];
  /** Hard cap on the reply length. */
  maxTokens?: number;
  /** Sampling temperature (0–2). */
  temperature?: number;
  /** When set, used instead of the server's Mistral key. */
  provider?: AiProviderConfig;
}

/** Map a raw provider error to the house `AI_FAILED` (never leak internals). */
function logProviderError(err: unknown, stage: string, detail: unknown): never {
  if (err instanceof Error && err.name === "HttpError") throw err; // AI_NOT_CONFIGURED
  captureException(err, { stage });
  console.error(`${stage} failed:`, detail);
  throw aiFailedError("AI provider request failed");
}

/** Stream the server's Mistral key (text deltas). */
async function* streamMistral(
  system: string,
  messages: ChatMessage[],
  maxTokens?: number,
  temperature?: number,
): AsyncGenerator<ChatStreamChunk> {
  let stream: Awaited<
    ReturnType<ReturnType<typeof getMistral>["chat"]["stream"]>
  >;
  try {
    stream = await getMistral().chat.stream({
      model: MISTRAL_MODEL,
      ...(maxTokens ? { maxTokens } : {}),
      ...(temperature !== undefined ? { temperature } : {}),
      messages: [
        { role: "system", content: system },
        ...messages.map((m) => ({ role: m.role, content: m.content })),
      ],
    });
  } catch (err) {
    logProviderError(err, "mistral.chat.stream", err);
  }

  try {
    for await (const event of stream) {
      const choice = event.data?.choices?.[0];
      const content = choice?.delta?.content;
      if (typeof content === "string" && content.length > 0) {
        yield { type: "delta", text: content };
      }
      const usage = event.data?.usage;
      if (usage) yield { type: "usage", tokens: usage.totalTokens };
    }
  } catch (err) {
    logProviderError(err, "mistral.chat.stream.iterate", err);
  }
}

/** Parse one `data:` line from an OpenAI-compatible SSE stream. */
function parseOpenAIStreamLine(line: string): ChatStreamChunk | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) return null;
  const data = trimmed.slice(5).trim();
  if (!data || data === "[DONE]") return null;

  let json: {
    choices?: Array<{ delta?: { content?: unknown } }>;
    usage?: { total_tokens?: number };
  };
  try {
    json = JSON.parse(data);
  } catch {
    return null;
  }

  const content = json.choices?.[0]?.delta?.content;
  if (typeof content === "string" && content.length > 0) {
    return { type: "delta", text: content };
  }
  if (json.usage?.total_tokens) {
    return { type: "usage", tokens: json.usage.total_tokens };
  }
  return null;
}

/** Stream a user-configured OpenAI-compatible endpoint (text deltas). */
async function* streamOpenAICompatible(
  provider: AiProviderConfig,
  system: string,
  messages: ChatMessage[],
  maxTokens?: number,
  temperature?: number,
): AsyncGenerator<ChatStreamChunk> {
  const url = `${provider.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const body: Record<string, unknown> = {
    model: provider.model,
    stream: true,
    stream_options: { include_usage: true },
    messages: [
      { role: "system", content: system },
      ...messages.map((m) => ({ role: m.role, content: m.content })),
    ],
  };
  if (maxTokens) body.max_tokens = maxTokens;
  if (temperature !== undefined) body.temperature = temperature;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    logProviderError(err, "provider.stream.fetch", err);
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    logProviderError(
      new Error(`AI provider responded ${res.status}`),
      "provider.stream.http",
      { status: res.status, preview: detail.slice(0, 300) },
    );
  }
  if (!res.body) throw aiFailedError("AI provider returned no stream");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf("\n");
      while (newline >= 0) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        const chunk = parseOpenAIStreamLine(line);
        if (chunk) yield chunk;
        newline = buffer.indexOf("\n");
      }
    }
    if (buffer.trim()) {
      const chunk = parseOpenAIStreamLine(buffer);
      if (chunk) yield chunk;
    }
  } catch (err) {
    logProviderError(err, "provider.stream.iterate", err);
  } finally {
    reader.releaseLock();
  }
}

/**
 * Stream a free-form chat reply as text deltas.
 *
 * The streaming sibling of `completeChatJson`: no JSON mode and no Zod
 * validation (the reply is prose rendered live). Both backends are supported;
 * `provider` takes precedence over the server's Mistral key.
 */
export async function* streamChatText(
  input: StreamChatInput,
): AsyncGenerator<ChatStreamChunk> {
  const generator = input.provider
    ? streamOpenAICompatible(
        input.provider,
        input.system,
        input.messages,
        input.maxTokens,
        input.temperature,
      )
    : streamMistral(
        input.system,
        input.messages,
        input.maxTokens,
        input.temperature,
      );
  yield* generator;
}
