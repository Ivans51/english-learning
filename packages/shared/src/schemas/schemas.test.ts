import { describe, expect, it } from "vitest";
import {
  analyzerModelOutputSchema,
  analyzerRequestSchema,
  createAiProviderSchema,
  discoveryModelDraftSchema,
  discoveryModelDraftSchemaFor,
  discoveryRequestSchema,
  discoveryResponseSchema,
  isLinguisticMetadataComplete,
  learningItemSchema,
  levelSchema,
  linguisticMetadataSchema,
  linguisticTypeSchema,
  normalizeSentence,
  normalizeShortAnswer,
  normalizeTerm,
  ratingSchema,
  requiredMetadataKeys,
  STUDY_TYPE_FORMAT_MAP,
  saveLearningItemSchema,
  shortAnswerModelOutputSchema,
  studyAnswerRequestSchema,
  studyAnswerResponseSchema,
  studyExerciseAnswerKeySchema,
  studyExerciseModelOutputSchema,
  studyExerciseModelOutputSchemaFor,
  studyExercisePromptSchema,
  studyExercisePublicSchema,
  studyExerciseResultSchema,
  studyQueueItemSchema,
  studyQueueResponseSchema,
  updateLearningItemSchema,
  updateProfileSchema,
  userSchema,
  validateLinguisticMetadata,
  vaultQuerySchema,
} from "..";

const UUID = "123e4567-e89b-12d3-a456-426614174000";
const NOW = "2026-12-31T12:00:00.000Z";

const validSrs = {
  masteryLevel: 2,
  intervalDays: 8,
  easeFactor: 2.5,
  nextReviewAt: NOW,
  lapseCount: 0,
  timesReviewed: 3,
  lastReviewResult: "good" as const,
};

const validContext = {
  sentence: "The team had to give up on the launch.",
  translation: "El equipo tuvo que abandonar el lanzamiento.",
  targetSurface: "give up",
};

const validItem = {
  id: UUID,
  term: "give up",
  normalizedTerm: "give up",
  translation: "rendirse",
  phonetic: "/ɡɪv ʌp/",
  type: "PHRASAL_VERB" as const,
  metadata: { baseVerb: "give", separable: true },
  source: "manual" as const,
  srs: validSrs,
  contexts: [
    {
      id: UUID,
      userId: UUID,
      itemId: UUID,
      ...validContext,
      source: "manual" as const,
      createdAt: NOW,
    },
  ],
  archivedAt: null,
  createdAt: NOW,
  updatedAt: NOW,
};

describe("level and provider infra schemas", () => {
  it("keeps CEFR levels", () => {
    expect(levelSchema.safeParse("B2").success).toBe(true);
    expect(levelSchema.safeParse("b2").success).toBe(false);
  });

  it("keeps provider creation validation", () => {
    expect(
      createAiProviderSchema.safeParse({
        name: "My provider",
        baseUrl: "https://api.example.com/v1",
        apiKey: "secret",
        model: "model",
      }).success,
    ).toBe(true);
  });
});

describe("linguistic helpers", () => {
  it("keeps the exact ten-type enum", () => {
    expect(linguisticTypeSchema.options).toEqual([
      "VOCAB",
      "PHRASAL_VERB",
      "IDIOM",
      "COLLOCATION",
      "SLANG",
      "REDUCTION",
      "CONTRACTION",
      "FALSE_FRIEND",
      "TAG_QUESTION",
      "COMPOUND_OR_BLEND",
    ]);
  });

  it("normalizes NFKC, apostrophes, case and whitespace", () => {
    expect(normalizeTerm("  Give   UP  ")).toBe("give up");
    expect(normalizeTerm("can’t")).toBe("can't");
    expect(normalizeSentence("  I\u00A0can’t   go! ")).toBe("i can't go!");
  });

  it("strips trailing sentence punctuation for short answers", () => {
    expect(normalizeShortAnswer("  Give up! ")).toBe("give up");
    expect(normalizeShortAnswer("give up...")).toBe("give up");
  });

  it("enforces type-specific required metadata", () => {
    expect(
      isLinguisticMetadataComplete("VOCAB", { partOfSpeech: "noun" }),
    ).toBe(true);
    expect(isLinguisticMetadataComplete("VOCAB", {})).toBe(false);
    expect(
      validateLinguisticMetadata("IDIOM", {
        literalMeaning: "literal",
        figurativeMeaning: "figurative",
      }),
    ).toEqual([]);
    expect(
      validateLinguisticMetadata("COMPOUND_OR_BLEND", {
        components: ["break", "fast"],
      }),
    ).toEqual(["metadata.formation is required for COMPOUND_OR_BLEND"]);
    expect(
      validateLinguisticMetadata("TAG_QUESTION", {
        anchorAuxiliary: "is",
        polarity: "negative",
      }),
    ).toEqual([]);
  });

  it("exposes required metadata keys per type", () => {
    expect(requiredMetadataKeys("VOCAB")).toEqual(["partOfSpeech"]);
    expect(requiredMetadataKeys("IDIOM")).toEqual([
      "literalMeaning",
      "figurativeMeaning",
    ]);
    const copy = requiredMetadataKeys("PHRASAL_VERB");
    copy.push("notes");
    expect(requiredMetadataKeys("PHRASAL_VERB")).toEqual(["baseVerb"]);
  });

  it("rejects metadata with unknown fields", () => {
    expect(
      linguisticMetadataSchema.safeParse({ partOfSpeech: "noun", extra: 1 })
        .success,
    ).toBe(false);
  });
});

describe("srs schemas", () => {
  it("accepts ratings and valid SRS state", () => {
    expect(ratingSchema.options).toEqual(["again", "hard", "good", "easy"]);
    expect(learningItemSchema.safeParse(validItem).success).toBe(true);
  });

  it("rejects out-of-range SRS values", () => {
    expect(
      learningItemSchema.safeParse({
        ...validItem,
        srs: { ...validSrs, easeFactor: 3.1 },
      }).success,
    ).toBe(false);
    expect(
      learningItemSchema.safeParse({
        ...validItem,
        srs: { ...validSrs, masteryLevel: 6 },
      }).success,
    ).toBe(false);
    expect(
      learningItemSchema.safeParse({
        ...validItem,
        srs: { ...validSrs, nextReviewAt: "not-a-date" },
      }).success,
    ).toBe(false);
  });
});

describe("learning item schemas", () => {
  it("saves a valid item and defaults metadata", () => {
    const parsed = saveLearningItemSchema.safeParse({
      term: "give up",
      translation: "rendirse",
      type: "VOCAB",
      source: "manual",
      metadata: { partOfSpeech: "verb" },
      context: validContext,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.metadata).toEqual({ partOfSpeech: "verb" });
    }
  });

  it("allows updating term alone", () => {
    const parsed = updateLearningItemSchema.safeParse({ term: "give in" });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).toEqual({ term: "give in" });
    expect(updateLearningItemSchema.safeParse({ term: "   " }).success).toBe(
      false,
    );
  });

  it("rejects missing type-specific metadata", () => {
    expect(
      saveLearningItemSchema.safeParse({
        term: "give up",
        translation: "rendirse",
        type: "PHRASAL_VERB",
        source: "manual",
      }).success,
    ).toBe(false);
  });

  it("validates update metadata when type and metadata are both present", () => {
    expect(
      updateLearningItemSchema.safeParse({
        type: "IDIOM",
        metadata: { literalMeaning: "literal" },
      }).success,
    ).toBe(false);
    expect(
      updateLearningItemSchema.safeParse({
        type: "IDIOM",
        metadata: {
          literalMeaning: "literal",
          figurativeMeaning: "figurative",
        },
      }).success,
    ).toBe(true);
    expect(updateLearningItemSchema.safeParse({}).success).toBe(false);
  });

  it("coerces vault query defaults and bounds", () => {
    const parsed = vaultQuerySchema.parse({});
    expect(parsed).toEqual({
      status: "active",
      page: 1,
      limit: 50,
    });
    expect(vaultQuerySchema.safeParse({ mastery: "review" }).success).toBe(
      true,
    );
    expect(vaultQuerySchema.safeParse({ limit: 101 }).success).toBe(false);
  });
});

describe("analyzer schemas", () => {
  const expression = {
    term: "give up",
    type: "PHRASAL_VERB" as const,
    translation: "rendirse",
    context: validContext,
    metadata: { baseVerb: "give" },
  };

  it("accepts the request and a valid model output", () => {
    expect(analyzerRequestSchema.parse({ text: "hola" })).toEqual({
      text: "hola",
      source: "auto",
      target: "es",
    });
    expect(
      analyzerModelOutputSchema.safeParse({
        detectedSource: "es",
        translations: ["hello"],
        phonetic: null,
        partOfSpeech: null,
        expressions: [expression],
      }).success,
    ).toBe(true);
  });

  it("rejects targetSurface missing from sentence", () => {
    expect(
      analyzerModelOutputSchema.safeParse({
        detectedSource: "es",
        translations: ["hello"],
        phonetic: null,
        partOfSpeech: null,
        expressions: [
          {
            ...expression,
            context: { ...validContext, targetSurface: "look after" },
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects duplicates after term normalization without echoing the term", () => {
    const result = analyzerModelOutputSchema.safeParse({
      detectedSource: "es",
      translations: ["hello"],
      phonetic: null,
      partOfSpeech: null,
      expressions: [expression, { ...expression, term: "  Give UP " }],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((issue) => issue.message);
      expect(messages).toContain(
        "Duplicate expression term after normalization",
      );
      expect(messages.join(" ")).not.toContain("Give UP");
    }
  });

  it("rejects missing metadata and too many expressions", () => {
    expect(
      analyzerModelOutputSchema.safeParse({
        detectedSource: "es",
        translations: ["hello"],
        phonetic: null,
        partOfSpeech: null,
        expressions: [{ ...expression, metadata: {} }],
      }).success,
    ).toBe(false);
    expect(
      analyzerModelOutputSchema.safeParse({
        detectedSource: "es",
        translations: ["hello"],
        phonetic: null,
        partOfSpeech: null,
        expressions: Array.from({ length: 9 }, (_, i) => ({
          ...expression,
          term: `term ${i}`,
          context: { ...validContext, targetSurface: "give up" },
        })),
      }).success,
    ).toBe(false);
  });
});

describe("discovery schemas", () => {
  const card = (index: number) => ({
    term: `term ${index}`,
    translation: `translation ${index}`,
    context: {
      sentence: `This is term ${index} in context.`,
      targetSurface: `term ${index}`,
    },
    metadata: { partOfSpeech: "noun" },
  });

  it("accepts optional excludeTerms and validates their bounds", () => {
    const parsed = discoveryRequestSchema.parse({
      type: "VOCAB",
      topic: "food",
      excludeTerms: ["  give up  ", "actual"],
    });
    expect(parsed).toEqual({
      type: "VOCAB",
      topic: "food",
      excludeTerms: ["give up", "actual"],
    });
    expect(
      discoveryRequestSchema.safeParse({
        type: "VOCAB",
        topic: "food",
        excludeTerms: ["   "],
      }).success,
    ).toBe(false);
    expect(
      discoveryRequestSchema.safeParse({
        type: "VOCAB",
        topic: "food",
        excludeTerms: ["x".repeat(121)],
      }).success,
    ).toBe(false);
    expect(
      discoveryRequestSchema.safeParse({
        type: "VOCAB",
        topic: "food",
        excludeTerms: Array.from(
          { length: 101 },
          (_, index) => `term ${index}`,
        ),
      }).success,
    ).toBe(false);
  });

  it("requires exactly five cards and unique normalized terms", () => {
    expect(
      discoveryRequestSchema.safeParse({ type: "VOCAB", topic: "food" })
        .success,
    ).toBe(true);
    expect(
      discoveryModelDraftSchema.safeParse({
        cards: [card(1), card(2), card(3), card(4)],
      }).success,
    ).toBe(false);
    expect(
      discoveryModelDraftSchema.safeParse({
        cards: [card(1), card(1), card(3), card(4), card(5)],
      }).success,
    ).toBe(false);
    expect(
      discoveryModelDraftSchema.safeParse({
        cards: Array.from({ length: 5 }, (_, i) => card(i)),
      }).success,
    ).toBe(true);
  });

  it("enforces the caller's item type on metadata", () => {
    expect(
      discoveryModelDraftSchemaFor("VOCAB").safeParse({
        cards: Array.from({ length: 5 }, (_, i) => card(i)),
      }).success,
    ).toBe(true);
    expect(
      discoveryModelDraftSchemaFor("PHRASAL_VERB").safeParse({
        cards: Array.from({ length: 5 }, (_, i) => card(i)),
      }).success,
    ).toBe(false);
  });

  it("validates the response with injected ids and type", () => {
    const cards = Array.from({ length: 5 }, (_, i) => ({
      ...card(i),
      id: UUID,
      type: "VOCAB" as const,
    }));
    expect(
      discoveryResponseSchema.safeParse({
        type: "VOCAB",
        topic: "food",
        cards,
      }).success,
    ).toBe(true);
    expect(
      discoveryResponseSchema.safeParse({
        type: "VOCAB",
        topic: "food",
        cards: cards.map((value, index) =>
          index === 0 ? { ...value, type: "IDIOM" } : value,
        ),
      }).success,
    ).toBe(false);
  });
});

describe("study schemas", () => {
  const prompt = {
    prompt: "Choose the best option.",
    stem: "I need to ___ on the launch.",
    options: [
      { id: "A", text: "give up" },
      { id: "B", text: "look after" },
    ],
  };
  const answerKey = {
    correctOptionId: "A",
    explanation: "Give up means to stop trying.",
  };

  it("validates cloze model output and its public payload separately", () => {
    expect(
      studyExerciseModelOutputSchema.safeParse({
        kind: "cloze",
        ...prompt,
        ...answerKey,
      }).success,
    ).toBe(true);
    expect(
      studyExerciseModelOutputSchema.safeParse({
        kind: "cloze",
        ...prompt,
        stem: "No placeholder here.",
        ...answerKey,
      }).success,
    ).toBe(false);
    expect(
      studyExercisePromptSchema.safeParse({ ...prompt, correctOptionId: "A" })
        .success,
    ).toBe(false);
    expect(studyExercisePromptSchema.safeParse(prompt).success).toBe(true);
  });

  it("rejects duplicate option ids, unknown correct option and HTML", () => {
    expect(
      studyExerciseModelOutputSchema.safeParse({
        kind: "multiple_choice",
        ...prompt,
        options: [
          { id: "A", text: "one" },
          { id: "A", text: "two" },
        ],
        ...answerKey,
      }).success,
    ).toBe(false);
    expect(
      studyExerciseModelOutputSchema.safeParse({
        kind: "multiple_choice",
        ...prompt,
        correctOptionId: "D",
        explanation: "Because.",
      }).success,
    ).toBe(false);
    expect(
      studyExerciseModelOutputSchema.safeParse({
        kind: "multiple_choice",
        ...prompt,
        prompt: "<b>Choose</b>",
        ...answerKey,
      }).success,
    ).toBe(false);
  });

  it("validates short-answer model output and answer keys", () => {
    expect(
      shortAnswerModelOutputSchema.safeParse({
        kind: "short_answer",
        prompt: "Answer in one phrase.",
        stem: "Replace the phrasal verb.",
        acceptedAnswers: ["give up", "quit"],
        explanation: "Both fit.",
      }).success,
    ).toBe(true);
    expect(
      shortAnswerModelOutputSchema.safeParse({
        kind: "short_answer",
        prompt: "Answer.",
        stem: "Stem.",
        acceptedAnswers: ["give up", "Give up!"],
        explanation: "Duplicate after normalization.",
      }).success,
    ).toBe(false);
    expect(
      studyExerciseAnswerKeySchema.safeParse({
        acceptedAnswers: ["give up"],
        explanation: "Yes.",
      }).success,
    ).toBe(true);
  });

  it("validates public exercises, graded results and answer requests", () => {
    expect(
      studyExercisePublicSchema.safeParse({
        id: UUID,
        itemId: UUID,
        type: "COLLOCATION",
        format: "collocation_cloze",
        kind: "cloze",
        ...prompt,
        expiresAt: NOW,
      }).success,
    ).toBe(true);
    expect(
      studyExercisePublicSchema.safeParse({
        id: UUID,
        itemId: UUID,
        type: "COLLOCATION",
        format: "collocation_cloze",
        kind: "cloze",
        prompt: "Choose.",
        stem: "One ___ only.",
        expiresAt: NOW,
      }).success,
    ).toBe(false);
    expect(
      studyExerciseResultSchema.safeParse({
        correct: true,
        correctAnswer: "give up",
        explanation: "Correct.",
        rating: "good",
        srs: validSrs,
      }).success,
    ).toBe(true);
    expect(
      studyAnswerRequestSchema.safeParse({ answer: "give up" }).success,
    ).toBe(true);
    expect(studyAnswerRequestSchema.safeParse({ answer: "" }).success).toBe(
      false,
    );
  });

  it("validates answer and queue responses", () => {
    expect(
      studyAnswerResponseSchema.safeParse({
        correct: true,
        correctAnswer: "give up",
        explanation: "Correct.",
        rating: "good",
        srs: validSrs,
        reviewedToday: 1,
        dailyLimit: 10,
        dueCount: 4,
      }).success,
    ).toBe(true);
    expect(studyQueueItemSchema.safeParse(validItem).success).toBe(true);
    expect(
      studyQueueResponseSchema.safeParse({
        items: [validItem],
        dueCount: 1,
        reviewedToday: 0,
        dailyLimit: 10,
        remainingToday: 10,
        reason: null,
      }).success,
    ).toBe(true);
    expect(
      studyQueueResponseSchema.safeParse({
        items: [],
        dueCount: 0,
        reviewedToday: 0,
        dailyLimit: 10,
        remainingToday: 10,
        reason: "NO_DUE",
      }).success,
    ).toBe(true);
    expect(
      studyQueueResponseSchema.safeParse({
        items: [],
        dueCount: 0,
        reviewedToday: 0,
        dailyLimit: 10,
        remainingToday: 10,
        reason: "READY",
      }).success,
    ).toBe(false);
    expect(
      studyQueueResponseSchema.safeParse({
        items: [],
        dueCount: 0,
        reviewedToday: 0,
        dailyLimit: 10,
        remainingToday: 10,
        reason: "UNKNOWN",
      }).success,
    ).toBe(false);
  });

  it("validates model output against the requested item type", () => {
    const clozeOutput = {
      kind: "cloze",
      ...prompt,
      ...answerKey,
    };
    expect(
      studyExerciseModelOutputSchemaFor("COLLOCATION").safeParse(clozeOutput)
        .success,
    ).toBe(true);
    expect(
      studyExerciseModelOutputSchemaFor("VOCAB").safeParse(clozeOutput).success,
    ).toBe(false);

    const falseFriendOutput = {
      kind: "multiple_choice",
      prompt: "Choose the meaning.",
      stem: "A library is not a {{term}} in English.",
      options: [
        { id: "A", text: "bookshop" },
        { id: "B", text: "library" },
      ],
      correctOptionId: "A",
      explanation: "Library means biblioteca.",
    };
    expect(
      studyExerciseModelOutputSchemaFor("FALSE_FRIEND").safeParse(
        falseFriendOutput,
      ).success,
    ).toBe(true);
    expect(
      studyExerciseModelOutputSchemaFor("FALSE_FRIEND").safeParse({
        ...falseFriendOutput,
        stem: "A library is not a bookshop in English.",
      }).success,
    ).toBe(false);

    expect(
      studyExerciseModelOutputSchemaFor("PHRASAL_VERB").safeParse({
        kind: "short_answer",
        prompt: "Replace the formal verb.",
        stem: "Replace 'abandon' with a phrasal verb: They had to ___.",
        acceptedAnswers: ["give up", "quit"],
        explanation: "Give up means abandon.",
      }).success,
    ).toBe(true);
    expect(
      studyExerciseModelOutputSchemaFor("PHRASAL_VERB").safeParse(
        falseFriendOutput,
      ).success,
    ).toBe(false);
    expect(
      studyExerciseModelOutputSchemaFor("VOCAB").safeParse({
        kind: "short_answer",
        prompt: "Recall the word.",
        stem: "Say the word for 'libro'.",
        acceptedAnswers: ["book"],
        explanation: "Book means libro.",
      }).success,
    ).toBe(true);
  });

  it("maps item types to their exercise formats", () => {
    expect(STUDY_TYPE_FORMAT_MAP.COLLOCATION).toEqual({
      format: "collocation_cloze",
      kinds: ["cloze"],
    });
    expect(STUDY_TYPE_FORMAT_MAP.IDIOM).toEqual({
      format: "idiom_figurative_vs_literal",
      kinds: ["multiple_choice"],
    });
    expect(STUDY_TYPE_FORMAT_MAP.FALSE_FRIEND).toEqual({
      format: "false_friend_trap",
      kinds: ["multiple_choice"],
    });
    expect(STUDY_TYPE_FORMAT_MAP.REDUCTION).toEqual({
      format: "reduction_register_choice",
      kinds: ["multiple_choice"],
    });
    expect(STUDY_TYPE_FORMAT_MAP.PHRASAL_VERB).toEqual({
      format: "phrasal_verb_replace",
      kinds: ["short_answer"],
    });
    expect(STUDY_TYPE_FORMAT_MAP.VOCAB).toEqual({
      format: "contextual_recall",
      kinds: ["multiple_choice", "short_answer"],
    });
  });
});

describe("user profile schema", () => {
  const valid = {
    id: UUID,
    clerkUserId: "user_123",
    displayName: "Ada",
    englishLevel: "B2",
    nativeLanguage: "es",
    dailyReviewLimit: 10,
    streak: 2,
    createdAt: NOW,
    updatedAt: NOW,
  };

  it("uses dailyReviewLimit in the 5-20 range", () => {
    expect(userSchema.safeParse(valid).success).toBe(true);
    expect(
      userSchema.safeParse({ ...valid, dailyReviewLimit: 4 }).success,
    ).toBe(false);
    expect(
      updateProfileSchema.safeParse({ dailyReviewLimit: 20 }).success,
    ).toBe(true);
    expect(
      updateProfileSchema.safeParse({ dailyReviewLimit: 21 }).success,
    ).toBe(false);
    expect(updateProfileSchema.safeParse({}).success).toBe(false);
  });
});
