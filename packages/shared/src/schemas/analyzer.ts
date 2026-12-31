import { z } from "zod";
import { contextInputSchema } from "./learning-items";
import {
  linguisticMetadataSchema,
  linguisticTypeSchema,
  normalizeSentence,
  normalizeTerm,
  validateLinguisticMetadata,
} from "./linguistic";

export const analyzerRequestSchema = z.object({
  text: z.string().trim().min(1).max(5000),
  source: z.enum(["auto", "en", "es"]).default("auto"),
  target: z.enum(["es", "en"]).default("es"),
});

export type AnalyzerRequest = z.infer<typeof analyzerRequestSchema>;

function expressionIssues(
  value: z.infer<typeof analyzerExpressionSchema>,
): string[] {
  const issues = validateLinguisticMetadata(value.type, value.metadata);
  const normalizedSentence = normalizeSentence(value.context.sentence);
  const normalizedTarget = normalizeSentence(value.context.targetSurface);
  if (!normalizedSentence.includes(normalizedTarget)) {
    issues.push(
      "context.targetSurface must appear in context.sentence (case, apostrophe and whitespace tolerant)",
    );
  }
  return issues;
}

export const analyzerExpressionSchema = z
  .object({
    term: z.string().trim().min(1).max(120),
    type: linguisticTypeSchema,
    translation: z.string().trim().min(1).max(300),
    context: contextInputSchema,
    metadata: linguisticMetadataSchema,
  })
  .superRefine((value, ctx) => {
    for (const message of expressionIssues(value)) {
      ctx.addIssue({ code: "custom", message });
    }
  });

export type AnalyzerExpression = z.infer<typeof analyzerExpressionSchema>;

/** Model output for `POST /api/analyze` (no `category` field). */
export const analyzerModelOutputSchema = z
  .object({
    detectedSource: z.enum(["en", "es"]),
    translations: z.array(z.string().trim().min(1).max(500)).min(1).max(3),
    phonetic: z.string().trim().min(1).max(160).nullable(),
    partOfSpeech: z.string().trim().min(1).max(60).nullable(),
    expressions: z.array(analyzerExpressionSchema).max(8),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.expressions.forEach((expression, index) => {
      const key = normalizeTerm(expression.term);
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          message: `Duplicate normalized expression term: ${expression.term}`,
          path: ["expressions", index, "term"],
        });
      }
      seen.add(key);
    });
  });

export type AnalyzerModelOutput = z.infer<typeof analyzerModelOutputSchema>;
