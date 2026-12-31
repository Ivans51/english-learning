import type { AnalyzerExpression } from "@english-learning/shared";
import { describe, expect, it } from "vitest";
import { buildAnalyzerSaveInput, expressionKey } from "./analyzer.helpers";

const expression: AnalyzerExpression = {
  term: "Gonna",
  type: "REDUCTION",
  translation: "going to",
  context: {
    sentence: "I'm gonna call you later.",
    translation: "Te llamaré más tarde.",
    targetSurface: "gonna",
  },
  metadata: { fullForm: "going to", notes: "Common in informal speech." },
};

describe("expressionKey", () => {
  it("uses the normalized term and type so duplicate terms stay distinct", () => {
    expect(expressionKey(expression)).toBe("gonna::REDUCTION");
    expect(
      expressionKey({ ...expression, term: "  GONNA  ", type: "SLANG" }),
    ).toBe("gonna::SLANG");
  });

  it("normalizes apostrophe variants", () => {
    expect(
      expressionKey({ ...expression, term: "Don’t", type: "CONTRACTION" }),
    ).toBe("don't::CONTRACTION");
  });
});

describe("buildAnalyzerSaveInput", () => {
  it("builds an analyzer-sourced save payload with the global phonetic", () => {
    expect(buildAnalyzerSaveInput(expression, { phonetic: "/ˈɡənə/" })).toEqual(
      {
        term: "Gonna",
        translation: "going to",
        type: "REDUCTION",
        metadata: {
          fullForm: "going to",
          notes: "Common in informal speech.",
        },
        source: "analyzer",
        phonetic: "/ˈɡənə/",
        context: expression.context,
      },
    );
  });

  it("stores null when the analyzer had no phonetic", () => {
    const input = buildAnalyzerSaveInput(expression, { phonetic: null });
    expect(input.phonetic).toBeNull();
    expect(input.source).toBe("analyzer");
  });
});
