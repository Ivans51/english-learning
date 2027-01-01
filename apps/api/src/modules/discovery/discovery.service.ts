import { randomUUID } from "node:crypto";
import {
  type DiscoveryRequest,
  type DiscoveryResponse,
  discoveryModelDraftSchemaFor,
  discoveryResponseSchema,
  type LinguisticType,
  normalizeTerm,
} from "@english-learning/shared";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { getDb } from "../../db";
import { learningItems } from "../../db/schema";
import { completeJson } from "../../lib/ai";
import { aiFailedError } from "../../lib/errors";
import { generateWithUsage, requireActiveProvider } from "../ai/ai.usage";
import { buildDiscoveryPrompt } from "./discovery.prompt";

const RECENT_TERMS_LIMIT = 30;
const MAX_EXCLUDED_TERMS = 80;
const DISCOVERY_TEMPERATURE = 0.85;

/**
 * Merges saved learning-item terms with client-supplied seen terms, removing
 * case/whitespace duplicates (via `normalizeTerm`) and capping the prompt list.
 */
export function mergeExcludedTerms(
  savedTerms: readonly string[],
  requestedTerms: readonly string[] = [],
  limit = MAX_EXCLUDED_TERMS,
): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const raw of [...savedTerms, ...requestedTerms]) {
    const term = raw.trim();
    if (!term) continue;
    const key = normalizeTerm(term);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(term);
    if (merged.length >= limit) break;
  }
  return merged;
}

/** Type-aware draft schema that also rejects any excluded normalized term. */
export function buildDiscoveryDraftSchema(
  type: LinguisticType,
  excludedTerms: readonly string[],
) {
  const excluded = new Set(excludedTerms.map((term) => normalizeTerm(term)));
  return discoveryModelDraftSchemaFor(type).superRefine((value, ctx) => {
    value.cards.forEach((card, index) => {
      if (excluded.has(normalizeTerm(card.term))) {
        ctx.addIssue({
          code: "custom",
          message: "Excluded or already-seen term must not be generated",
          path: ["cards", index, "term"],
        });
      }
    });
  });
}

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
  const savedTerms = await listRecentTermsForType(userId, input.type);
  const excludeTerms = mergeExcludedTerms(savedTerms, input.excludeTerms);
  const { system, user } = buildDiscoveryPrompt(input, excludeTerms);
  const schema = buildDiscoveryDraftSchema(input.type, excludeTerms);

  const data = await generateWithUsage({
    userId,
    action: "discover",
    provider,
    run: async () => {
      const completion = await completeJson({
        system,
        user,
        schema,
        provider,
        temperature: DISCOVERY_TEMPERATURE,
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
