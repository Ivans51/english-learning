import { getDb } from "../../db";
import { aiUsageLogs } from "../../db/schema";
import { noAiProviderError } from "../../lib/errors";
import { captureException } from "../../lib/sentry";
import {
  type ActiveProviderConfig,
  getActiveProviderConfig,
} from "../providers/providers.service";

export type AiAction = "analyze" | "discover" | "study_exercise" | "tts";

/**
 * Counts a *successful* generation. Failures are logged, never thrown: a
 * successful explanation must not be lost because the usage row wouldn't insert.
 */
async function recordUsage(
  userId: string,
  action: AiAction,
  model: string,
  tokens?: number,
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
  provider: ActiveProviderConfig;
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
  await recordUsage(userId, action, provider.model, tokens);
  return data;
}

/** Resolves the user's active provider or fails fast with NO_AI_PROVIDER. */
export async function requireActiveProvider(
  userId: string,
): Promise<ActiveProviderConfig> {
  const provider = await getActiveProviderConfig(userId);
  if (!provider) throw noAiProviderError();
  return provider;
}

/** Resolves the user's active provider, generates once, and records usage. */
export async function generateForUser<T>(
  userId: string,
  action: AiAction,
  run: (
    provider: ActiveProviderConfig,
  ) => Promise<{ data: T; tokens?: number }>,
): Promise<{ data: T; provider: ActiveProviderConfig }> {
  const provider = await requireActiveProvider(userId);
  const data = await generateWithUsage({
    userId,
    action,
    provider,
    run: () => run(provider),
  });
  return { data, provider };
}
