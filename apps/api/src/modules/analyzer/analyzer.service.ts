import {
  type AnalyzerRequest,
  type AnalyzerResponse,
  analyzerModelOutputSchema,
} from "@english-learning/shared";
import { completeJson } from "../../lib/mistral";
import { generateForUser } from "../ai/ai.usage";
import { buildAnalyzerPrompt } from "./analyzer.prompt";

const ANALYZER_TEMPERATURE = 0.2;

/**
 * POST /api/translate — one JSON-mode provider call (plus at most one repair
 * retry) validated by `analyzerModelOutputSchema`. Usage is recorded once on
 * success under the `analyze` action with aggregated tokens.
 */
export async function analyzeText(
  userId: string,
  input: AnalyzerRequest,
): Promise<AnalyzerResponse> {
  const { system, user } = buildAnalyzerPrompt(input);
  const { data } = await generateForUser(userId, "analyze", (provider) =>
    completeJson({
      system,
      user,
      schema: analyzerModelOutputSchema,
      provider: provider ?? undefined,
      temperature: ANALYZER_TEMPERATURE,
      maxRepairAttempts: 1,
    }),
  );
  return data;
}
