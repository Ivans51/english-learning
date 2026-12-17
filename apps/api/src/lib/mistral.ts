import { Mistral } from "@mistralai/mistralai";
import type { z } from "zod";
import { env } from "../config/env";
import { aiFailedError, aiNotConfiguredError, HttpError } from "./errors";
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
  /** Sampling temperature (0–2). Omit for the provider's own default. */
  temperature?: number;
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

// Allow room for structured lessons and provider metadata while bounding each call.
const PROVIDER_RESPONSE_MAX_BYTES = 1024 * 1024;
const PROVIDER_ERROR_PREVIEW_MAX_BYTES = 1200;
const PROVIDER_TIMEOUT_MS = 60_000;

async function readProviderBody(
  body: Response["body"],
  maxBytes: number,
  truncate = false,
): Promise<string> {
  if (!body) return "";
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let remaining = maxBytes;
  let text = "";
  let done = false;

  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) {
        done = true;
        break;
      }

      // Fetch exposes decoded bytes; Content-Length can describe compressed data.
      if (chunk.value.byteLength > remaining && !truncate) {
        throw new Error("AI provider response too large");
      }
      text += decoder.decode(chunk.value.subarray(0, remaining), {
        stream: true,
      });
      remaining -= chunk.value.byteLength;
      if (truncate && remaining <= 0) break;
    }
    return text + decoder.decode();
  } finally {
    // Do not wait for the upstream to acknowledge cancellation.
    if (!done) void reader.cancel().catch(() => {});
    reader.releaseLock();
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

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });

    if (!res.ok) {
      const detail = await readProviderBody(
        res.body,
        PROVIDER_ERROR_PREVIEW_MAX_BYTES,
        true,
      ).catch(() => "");
      const preview = detail.slice(0, 300);
      captureException(new Error(`AI provider responded ${res.status}`), {
        stage: "provider.http",
        status: res.status,
        preview,
      });
      console.error("ai provider responded with error:", res.status, preview);
      throw aiFailedError(`AI provider request failed (${res.status})`);
    }

    const json = JSON.parse(
      await readProviderBody(res.body, PROVIDER_RESPONSE_MAX_BYTES),
    ) as {
      choices?: Array<{ message?: { content?: unknown } }>;
      usage?: { total_tokens?: number };
    };
    const content = json.choices?.[0]?.message?.content;
    return {
      content: typeof content === "string" ? content : undefined,
      tokens: json.usage?.total_tokens,
    };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    captureException(err, {
      stage: "provider.complete",
      baseUrl: provider.baseUrl,
      model: provider.model,
    });
    console.error("ai provider request failed:", err);
    throw aiFailedError("AI provider request failed");
  }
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
        input.temperature,
      )
    : await callMistral(
        input.system,
        input.messages,
        maxTokens,
        input.temperature,
      );

  const data = parseAndValidate(content, input.schema, "ai.chat");
  return { data, tokens };
}
