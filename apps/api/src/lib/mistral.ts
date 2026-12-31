import { Mistral } from "@mistralai/mistralai";
import type { z } from "zod";
import { env } from "../config/env";
import { aiFailedError, aiNotConfiguredError, type HttpError } from "./errors";
import { postProviderCompletion } from "./provider-request";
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
  /**
   * Number of JSON repair retries after a parse/schema failure. Defaults to 1
   * and never retries transport/provider errors.
   */
  maxRepairAttempts?: number;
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

/** Call a user-configured OpenAI-compatible endpoint (JSON mode). */
async function callOpenAICompatible(
  provider: AiProviderConfig,
  system: string,
  messages: ChatMessage[],
  maxTokens?: number,
  temperature?: number,
): Promise<RawCompletion> {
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

  let response: Awaited<ReturnType<typeof postProviderCompletion>>;
  try {
    response = await postProviderCompletion(
      provider.baseUrl,
      provider.apiKey,
      JSON.stringify(body),
    );
  } catch (err) {
    captureException(err, { stage: "provider.request", model: provider.model });
    console.error("ai provider request failed:", err);
    throw aiFailedError("AI provider request failed");
  }

  if (response.status < 200 || response.status >= 300) {
    const preview = response.text.slice(0, 300);
    captureException(new Error(`AI provider responded ${response.status}`), {
      stage: "provider.http",
      status: response.status,
      preview,
    });
    console.error(
      "ai provider responded with error:",
      response.status,
      preview,
    );
    throw aiFailedError(`AI provider request failed (${response.status})`);
  }

  let json: {
    choices?: Array<{ message?: { content?: unknown } }>;
    usage?: { total_tokens?: number };
  };
  try {
    json = JSON.parse(response.text) as typeof json;
  } catch (err) {
    captureException(err, { stage: "provider.json", model: provider.model });
    console.error(
      "ai provider response was not JSON:",
      response.text.slice(0, 300),
    );
    throw aiFailedError("AI provider returned invalid JSON");
  }
  const content = json.choices?.[0]?.message?.content;
  return {
    content: typeof content === "string" ? content : undefined,
    tokens: json.usage?.total_tokens,
  };
}

interface ValidationFailure {
  ok: false;
  kind: "parse" | "schema";
  issues: string[];
}

interface ValidationSuccess<T> {
  ok: true;
  data: T;
}

type ValidationResult<T> = ValidationSuccess<T> | ValidationFailure;

function formatIssues(issues: z.core.$ZodIssue[]): string[] {
  return issues.slice(0, 10).map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join(".") : "root";
    const message =
      issue.message.length > 200
        ? `${issue.message.slice(0, 200)}...`
        : issue.message;
    return `${path}: ${message}`;
  });
}

/** Parse model JSON and validate it without logging raw model/user text. */
function validateContent<T>(
  content: string | undefined,
  schema: z.ZodType<T>,
): ValidationResult<T> {
  if (!content) {
    return { ok: false, kind: "parse", issues: ["response was empty"] };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch {
    return {
      ok: false,
      kind: "parse",
      issues: ["response was not valid JSON"],
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      kind: "schema",
      issues: formatIssues(parsed.error.issues),
    };
  }

  return { ok: true, data: parsed.data };
}

function validationError(stage: string, failure: ValidationFailure): HttpError {
  const error = new Error(
    failure.kind === "parse"
      ? "AI returned invalid JSON"
      : "AI response failed schema validation",
  );
  captureException(error, {
    stage: `${stage}.${failure.kind}`,
    issues: failure.issues,
  });
  console.error(
    failure.kind === "parse"
      ? "ai response was not valid JSON"
      : "ai response failed schema validation:",
    failure.issues,
  );
  return aiFailedError(
    failure.kind === "parse"
      ? "AI returned invalid JSON"
      : "AI response did not match the expected shape",
  );
}

/** Parse the model's JSON and validate it against the caller's schema. */
function parseAndValidate<T>(
  content: string | undefined,
  schema: z.ZodType<T>,
  stage: string,
): T {
  const result = validateContent(content, schema);
  if (!result.ok) throw validationError(stage, result);
  return result.data;
}

function addTokens(
  total: number | undefined,
  next: number | undefined,
): number | undefined {
  if (next === undefined) return total;
  return (total ?? 0) + next;
}

function repairPrompt(issues: string[]): string {
  const detail = issues.join("; ").slice(0, 1000);
  return [
    "Your previous response could not be validated.",
    `Validation errors: ${detail}`,
    "Return corrected JSON only that satisfies the required schema.",
    "Do not include markdown fences, prose, or explanations.",
  ].join("\n");
}

async function callModel(
  input: Pick<
    CompleteJsonInput<unknown>,
    "provider" | "system" | "maxTokens" | "temperature"
  >,
  messages: ChatMessage[],
): Promise<RawCompletion> {
  return input.provider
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
}

export async function completeJson<T>(
  input: CompleteJsonInput<T>,
): Promise<JsonCompletion<T>> {
  const messages: ChatMessage[] = [{ role: "user", content: input.user }];
  let aggregateTokens: number | undefined;
  let raw = await callModel(input, messages);
  aggregateTokens = addTokens(aggregateTokens, raw.tokens);
  let validation = validateContent(raw.content, input.schema);

  const maxRepairAttempts = Math.max(
    0,
    Math.floor(input.maxRepairAttempts ?? 1),
  );
  let repairs = 0;
  while (!validation.ok && repairs < maxRepairAttempts) {
    repairs += 1;
    const repairMessages: ChatMessage[] = [
      ...messages,
      { role: "assistant", content: raw.content ?? "" },
      { role: "user", content: repairPrompt(validation.issues) },
    ];
    raw = await callModel(input, repairMessages);
    aggregateTokens = addTokens(aggregateTokens, raw.tokens);
    validation = validateContent(raw.content, input.schema);
  }

  if (!validation.ok) {
    throw validationError("ai.json", validation);
  }
  return { data: validation.data, tokens: aggregateTokens };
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
