import { randomUUID } from "node:crypto";
import {
  type DiscoveryRequest,
  type DiscoveryResponse,
  discoveryModelDraftSchemaFor,
  discoveryResponseSchema,
  type LinguisticType,
} from "@english-learning/shared";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { getDb } from "../../db";
import { learningItems } from "../../db/schema";
import { completeJson } from "../../lib/ai";
import { aiFailedError } from "../../lib/errors";
import { generateWithUsage, requireActiveProvider } from "../ai/ai.usage";
import { buildDiscoveryPrompt } from "./discovery.prompt";

const RECENT_TERMS_LIMIT = 30;

/** Up to 30 most recent saved terms for this user and linguistic type. */
export async function listRecentTermsForType(
  userId: string,
  type: LinguisticType,
): Promise<string[]> {
  const rows = await getDb()
    .select({ term: learningItems.term })
    .from(learningItems)
    .where(
      and(
        eq(learningItems.userId, userId),
        eq(learningItems.type, type),
        isNotNull(learningItems.term),
      ),
    )
    .orderBy(
      desc(learningItems.updatedAt),
      desc(learningItems.createdAt),
      desc(learningItems.id),
    )
    .limit(RECENT_TERMS_LIMIT);
  return rows.map((row) => row.term);
}

/**
 * POST /api/discovery/cards — generates five ephemeral discovery cards using
 * one JSON-mode provider call (plus at most one repair retry). Only the AI
 * usage row is persisted; cards themselves never touch content tables.
 */
export async function discoverCards(
  userId: string,
  input: DiscoveryRequest,
): Promise<DiscoveryResponse> {
  const provider = await requireActiveProvider(userId);
  const avoidTerms = await listRecentTermsForType(userId, input.type);
  const { system, user } = buildDiscoveryPrompt(input, avoidTerms);

  const data = await generateWithUsage({
    userId,
    action: "discover",
    provider,
    run: async () => {
      const completion = await completeJson({
        system,
        user,
        schema: discoveryModelDraftSchemaFor(input.type),
        provider,
        maxRepairAttempts: 1,
      });

      const cards = completion.data.cards.map((card) => ({
        id: randomUUID(),
        type: input.type,
        ...card,
      }));
      const parsed = discoveryResponseSchema.safeParse({
        type: input.type,
        topic: input.topic,
        cards,
      });
      if (!parsed.success) {
        throw aiFailedError("AI discovery response failed validation");
      }
      return { data: parsed.data, tokens: completion.tokens };
    },
  });

  return data;
}
