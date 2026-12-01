import { Mistral } from "@mistralai/mistralai";
import type { z } from "zod";
import { env } from "../config/env";
import { aiFailedError, aiNotConfiguredError } from "./errors";
import { captureException } from "./sentry";

/**
 * Adapter for the Mistral API — the only file that talks to it.
 *
 * JSON mode (`responseFormat: { type: "json_object" }`) guarantees the model
 * answers with JSON, never prose; the caller's Zod schema then guarantees the
 * shape of that JSON before anything is written to Neon.
 */
export const MISTRAL_MODEL = "mistral-small-latest";

let client: Mistral | null = null;

/** Lazily built so importing the API never requires a key. */
export function getMistral(): Mistral {
  if (!env.MISTRAL_API_KEY) throw aiNotConfiguredError();
  client ??= new Mistral({ apiKey: env.MISTRAL_API_KEY });
  return client;
}

export interface JsonCompletion<T> {
  data: T;
  /** Total tokens reported by Mistral, for `ai_usage_logs`. */
  tokens?: number;
}

export interface CompleteJsonInput<T> {
  /** Spanish teacher prompt; must spell out every JSON key (JSON mode needs it). */
  system: string;
  user: string;
  schema: z.ZodType<T>;
}

export async function completeJson<T>(
  input: CompleteJsonInput<T>,
): Promise<JsonCompletion<T>> {
  let content: string | undefined;
  let tokens: number | undefined;

  try {
    const response = await getMistral().chat.complete({
      model: MISTRAL_MODEL,
      responseFormat: { type: "json_object" },
      messages: [
        { role: "system", content: input.system },
        { role: "user", content: input.user },
      ],
    });

    const message = response.choices?.[0]?.message?.content;
    content = typeof message === "string" ? message : undefined;
    tokens = response.usage?.totalTokens;
  } catch (err) {
    if (err instanceof Error && err.name === "HttpError") throw err; // AI_NOT_CONFIGURED
    captureException(err, {
      stage: "mistral.chat.complete",
      model: MISTRAL_MODEL,
    });
    console.error("mistral.chat.complete failed:", err);
    throw aiFailedError("Mistral request failed");
  }

  if (!content) throw aiFailedError("Mistral returned an empty response");

  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch {
    captureException(new Error("Mistral returned invalid JSON"), {
      stage: "mistral.parse",
      preview: content.slice(0, 500),
    });
    console.error("mistral response was not JSON:", content.slice(0, 500));
    throw aiFailedError("Mistral returned invalid JSON");
  }

  const parsed = input.schema.safeParse(raw);
  if (!parsed.success) {
    captureException(new Error("AI response failed schema validation"), {
      stage: "mistral.schema",
      issues: parsed.error.issues,
    });
    console.error("AI response failed schema validation:", parsed.error.issues);
    throw aiFailedError("AI response did not match the expected shape");
  }

  return { data: parsed.data, tokens };
}
