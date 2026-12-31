import { getDb } from "../../db";
import { aiUsageLogs } from "../../db/schema";
import { MISTRAL_MODEL } from "../../lib/mistral";
import { captureException } from "../../lib/sentry";
import {
  type ActiveProviderConfig,
  getActiveProviderConfig,
} from "../providers/providers.service";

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

type UsageGeneration<T> = {
  userId: string;
  action: AiAction;
  provider: ActiveProviderConfig | null;
  run: () => Promise<{ data: T; tokens?: number }>;
};

/** Runs one generation and records exactly one usage row when it succeeds. */
export async function generateWithUsage<T>({
  userId,
  action,
  provider,
  run,
}: UsageGeneration<T>): Promise<T> {
  const { data, tokens } = await run();
  await recordUsage(userId, action, tokens, provider?.model);
  return data;
}

/** Resolves the user's active provider, generates once, and records usage. */
export async function generateForUser<T>(
  userId: string,
  action: AiAction,
  run: (
    provider: ActiveProviderConfig | null,
  ) => Promise<{ data: T; tokens?: number }>,
): Promise<{ data: T; provider: ActiveProviderConfig | null }> {
  const provider = await getActiveProviderConfig(userId);
  const data = await generateWithUsage({
    userId,
    action,
    provider,
    run: () => run(provider),
  });
  return { data, provider };
}
