import {
  type AnalyzerExpression,
  type AnalyzerResponse,
  normalizeTerm,
  type SaveLearningItemInput,
} from "@english-learning/shared";

/** Stable per-expression UI key (schema guarantees unique normalized terms). */
export function expressionKey(expression: AnalyzerExpression): string {
  return `${normalizeTerm(expression.term)}::${expression.type}`;
}

/** Payload for one-click Save from the Analyzer. */
export function buildAnalyzerSaveInput(
  expression: AnalyzerExpression,
  response: Pick<AnalyzerResponse, "phonetic">,
): SaveLearningItemInput {
  return {
    term: expression.term,
    translation: expression.translation,
    type: expression.type,
    metadata: expression.metadata,
    source: "analyzer",
    phonetic: response.phonetic ?? null,
    context: expression.context,
  };
}
