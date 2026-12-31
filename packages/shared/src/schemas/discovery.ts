import { z } from "zod";
import { contextInputSchema } from "./learning-items";
import {
  type LinguisticType,
  linguisticMetadataSchema,
  linguisticTypeSchema,
  normalizeTerm,
  validateLinguisticMetadata,
} from "./linguistic";

export const discoveryRequestSchema = z.object({
  type: linguisticTypeSchema,
  topic: z.string().trim().min(1).max(80),
  excludeTerms: z.array(z.string().trim().min(1).max(120)).max(100).optional(),
});

export type DiscoveryRequest = z.infer<typeof discoveryRequestSchema>;

const discoveryCardDraftShape = {
  term: z.string().trim().min(1).max(120),
  translation: z.string().trim().min(1).max(300),
  context: contextInputSchema,
  metadata: linguisticMetadataSchema,
  hint: z.string().trim().min(1).max(300).optional(),
};

export const discoveryCardDraftSchema = z.object(discoveryCardDraftShape);

export type DiscoveryCardDraft = z.infer<typeof discoveryCardDraftSchema>;

function addUniqueTermIssues(
  cards: Array<{ term: string }>,
  ctx: z.RefinementCtx,
): void {
  const seen = new Set<string>();
  cards.forEach((card, index) => {
    const key = normalizeTerm(card.term);
    if (seen.has(key)) {
      ctx.addIssue({
        code: "custom",
        message: "Duplicate normalized term",
        path: ["cards", index, "term"],
      });
    }
    seen.add(key);
  });
}

const discoveryDraftBaseSchema = z
  .object({
    cards: z.array(discoveryCardDraftSchema).length(5),
  })
  .superRefine((value, ctx) => addUniqueTermIssues(value.cards, ctx));

/** Generic 5-card draft schema: exact length and unique normalized terms. */
export const discoveryModelDraftSchema = discoveryDraftBaseSchema;

export type DiscoveryModelDraft = z.infer<typeof discoveryModelDraftSchema>;

/**
 * Type-aware model draft schema. Use this in the discovery service because the
 * requested `type` is supplied by the caller, not by the model.
 */
export function discoveryModelDraftSchemaFor(type: LinguisticType) {
  return discoveryDraftBaseSchema.superRefine((value, ctx) => {
    value.cards.forEach((card, index) => {
      for (const message of validateLinguisticMetadata(type, card.metadata)) {
        ctx.addIssue({
          code: "custom",
          message,
          path: ["cards", index, "metadata"],
        });
      }
    });
  });
}

export const discoveryResponseCardSchema = z.object({
  id: z.string().uuid(),
  type: linguisticTypeSchema,
  ...discoveryCardDraftShape,
});

export type DiscoveryResponseCard = z.infer<typeof discoveryResponseCardSchema>;

/** Response schema with server-injected `id` and `type` per card. */
export const discoveryResponseSchema = z
  .object({
    type: linguisticTypeSchema,
    topic: z.string().trim().min(1).max(80),
    cards: z.array(discoveryResponseCardSchema).length(5),
  })
  .superRefine((value, ctx) => {
    addUniqueTermIssues(value.cards, ctx);
    value.cards.forEach((card, index) => {
      if (card.type !== value.type) {
        ctx.addIssue({
          code: "custom",
          message: "Card type must match the response type",
          path: ["cards", index, "type"],
        });
      }
      for (const message of validateLinguisticMetadata(
        card.type,
        card.metadata,
      )) {
        ctx.addIssue({
          code: "custom",
          message,
          path: ["cards", index, "metadata"],
        });
      }
    });
  });

export type DiscoveryResponse = z.infer<typeof discoveryResponseSchema>;
