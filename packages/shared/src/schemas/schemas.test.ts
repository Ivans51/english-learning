import { describe, expect, it } from "vitest";
import {
  aiEvaluationSchema,
  aiExampleSchema,
  aiProvidersResponseSchema,
  categoriesResponseSchema,
  categorySchema,
  chatReplySchema,
  completeStudySchema,
  createWordSchema,
  deleteAiProviderResponseSchema,
  deleteTopicResponseSchema,
  deleteWordResponseSchema,
  evaluateExerciseSchema,
  generateTopicSchema,
  levelSchema,
  setStudyStatusSchema,
  studyAverage,
  studyDifficultySchema,
  studyPackSchema,
  studyRandomQuerySchema,
  studyRandomResponseSchema,
  topicContentSchema,
  topicDraftSchema,
  topicSchema,
  topicsResponseSchema,
  updateProfileSchema,
  userSchema,
  wordExplanationSchema,
  wordsQuerySchema,
  wordsResponseSchema,
} from "..";

const UUID = "123e4567-e89b-12d3-a456-426614174000";

describe("levelSchema", () => {
  it("accepts valid levels", () => {
    expect(levelSchema.safeParse("A1").success).toBe(true);
    expect(levelSchema.safeParse("C2").success).toBe(true);
  });
  it("rejects invalid levels", () => {
    expect(levelSchema.safeParse("a1").success).toBe(false);
    expect(levelSchema.safeParse("").success).toBe(false);
    expect(levelSchema.safeParse(null).success).toBe(false);
  });
});

describe("createWordSchema", () => {
  it("accepts a minimal word", () => {
    expect(createWordSchema.safeParse({ term: "give up" }).success).toBe(true);
  });
  it("accepts optional fields", () => {
    const r = createWordSchema.safeParse({
      term: "give up",
      translation: "rendirse",
      phonetic: "/gɪv ʌp/",
      categoryId: UUID,
    });
    expect(r.success).toBe(true);
  });
  it("rejects missing or empty term", () => {
    expect(createWordSchema.safeParse({}).success).toBe(false);
    expect(createWordSchema.safeParse({ term: "" }).success).toBe(false);
  });
  it("rejects too-long term", () => {
    expect(createWordSchema.safeParse({ term: "x".repeat(81) }).success).toBe(
      false,
    );
  });
  it("rejects invalid categoryId and too-long translation", () => {
    expect(
      createWordSchema.safeParse({ term: "x", categoryId: "not-uuid" }).success,
    ).toBe(false);
    expect(
      createWordSchema.safeParse({ term: "x", translation: "y".repeat(201) })
        .success,
    ).toBe(false);
  });
});

describe("wordsQuerySchema", () => {
  it("accepts empty and valid filters", () => {
    expect(wordsQuerySchema.safeParse({}).success).toBe(true);
    expect(
      wordsQuerySchema.safeParse({ category: "business", q: "give" }).success,
    ).toBe(true);
  });
  it("rejects empty strings", () => {
    expect(wordsQuerySchema.safeParse({ category: "" }).success).toBe(false);
    expect(wordsQuerySchema.safeParse({ q: "" }).success).toBe(false);
  });
  it("parses hideMastered as a strict true/false query string", () => {
    expect(wordsQuerySchema.parse({ hideMastered: "true" }).hideMastered).toBe(
      true,
    );
    expect(wordsQuerySchema.parse({ hideMastered: "false" }).hideMastered).toBe(
      false,
    );
    expect(wordsQuerySchema.parse({}).hideMastered).toBe(false);
  });
  it("rejects any hideMastered value other than true/false", () => {
    for (const value of ["1", "0", "yes", "TRUE", "", true, false]) {
      expect(wordsQuerySchema.safeParse({ hideMastered: value }).success).toBe(
        false,
      );
    }
  });
});

describe("updateProfileSchema", () => {
  it("accepts a single field", () => {
    expect(updateProfileSchema.safeParse({ englishLevel: "B2" }).success).toBe(
      true,
    );
    expect(updateProfileSchema.safeParse({ dailyGoalWords: 25 }).success).toBe(
      true,
    );
  });
  it("accepts multiple fields", () => {
    expect(
      updateProfileSchema.safeParse({
        displayName: "Ana",
        englishLevel: "B2",
        dailyGoalWords: 25,
      }).success,
    ).toBe(true);
  });
  it("requires at least one field", () => {
    expect(updateProfileSchema.safeParse({}).success).toBe(false);
  });
  it("rejects out-of-range values", () => {
    expect(updateProfileSchema.safeParse({ dailyGoalWords: 0 }).success).toBe(
      false,
    );
    expect(updateProfileSchema.safeParse({ dailyGoalWords: 201 }).success).toBe(
      false,
    );
    expect(updateProfileSchema.safeParse({ displayName: "" }).success).toBe(
      false,
    );
  });
});

describe("userSchema", () => {
  const valid = {
    id: UUID,
    clerkUserId: "clerk_1",
    displayName: "Ana",
    englishLevel: "B2",
    nativeLanguage: "es",
    dailyGoalWords: 10,
    streak: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  it("accepts a valid user", () => {
    expect(userSchema.safeParse(valid).success).toBe(true);
  });
  it("rejects missing fields and invalid numbers", () => {
    expect(userSchema.safeParse({}).success).toBe(false);
    expect(userSchema.safeParse({ ...valid, streak: -1 }).success).toBe(false);
    expect(userSchema.safeParse({ ...valid, dailyGoalWords: 0 }).success).toBe(
      false,
    );
  });
});

describe("wordExplanationSchema", () => {
  const valid = {
    definition: "to stop",
    partOfSpeech: "verb",
    examples: [{ en: "give up", es: "rendirse", note: "phrasal" }],
    usageNotes: ["note"],
    commonMistakes: ["mistake"],
  };
  it("accepts valid payload", () => {
    expect(wordExplanationSchema.safeParse(valid).success).toBe(true);
  });
  it("rejects missing definition and non-array examples", () => {
    expect(
      wordExplanationSchema.safeParse({ ...valid, definition: undefined })
        .success,
    ).toBe(false);
    expect(
      wordExplanationSchema.safeParse({ ...valid, examples: "x" }).success,
    ).toBe(false);
  });
});

describe("topicContentSchema", () => {
  it("accepts valid content", () => {
    expect(
      topicContentSchema.safeParse({
        summary: "s",
        rules: ["r"],
        examples: [{ en: "e", es: "s", note: "n" }],
        commonMistakes: [],
      }).success,
    ).toBe(true);
  });
  it("rejects non-array rules", () => {
    expect(
      topicContentSchema.safeParse({
        summary: "s",
        rules: "r",
        examples: [],
        commonMistakes: [],
      }).success,
    ).toBe(false);
  });
});

describe("categorySchema", () => {
  it("accepts valid category", () => {
    expect(
      categorySchema.safeParse({
        id: UUID,
        slug: "business",
        name: "Negocios",
        description: null,
        icon: null,
        sortOrder: 0,
      }).success,
    ).toBe(true);
  });
  it("rejects empty slug/name", () => {
    expect(
      categorySchema.safeParse({
        id: UUID,
        slug: "",
        name: "x",
        description: null,
      }).success,
    ).toBe(false);
    expect(
      categorySchema.safeParse({
        id: UUID,
        slug: "x",
        name: "",
        description: null,
      }).success,
    ).toBe(false);
  });
});

describe("topicSchema", () => {
  it("accepts null contentAi", () => {
    expect(
      topicSchema.safeParse({
        id: UUID,
        slug: "has-vs-have",
        title: "Has vs Have",
        level: "A1",
        summary: null,
        contentAi: null,
        createdByUserId: null,
        canDelete: false,
      }).success,
    ).toBe(true);
  });
  it("rejects bad level and bad createdByUserId", () => {
    expect(
      topicSchema.safeParse({
        id: UUID,
        slug: "x",
        title: "x",
        level: "Z9",
        summary: null,
        contentAi: null,
        createdByUserId: null,
        canDelete: false,
      }).success,
    ).toBe(false);
    expect(
      topicSchema.safeParse({
        id: UUID,
        slug: "x",
        title: "x",
        level: "A1",
        summary: null,
        contentAi: null,
        createdByUserId: "not-uuid",
        canDelete: false,
      }).success,
    ).toBe(false);
  });
});

describe("generateTopicSchema", () => {
  it("accepts a typed title", () => {
    expect(
      generateTopicSchema.safeParse({ title: " Reported Speech " }).success,
    ).toBe(true);
  });
  it("rejects an empty or too long title", () => {
    expect(generateTopicSchema.safeParse({ title: "   " }).success).toBe(false);
    expect(
      generateTopicSchema.safeParse({ title: "x".repeat(121) }).success,
    ).toBe(false);
  });
});

describe("topicDraftSchema", () => {
  it("accepts a summary and a level", () => {
    expect(
      topicDraftSchema.safeParse({
        summary: "Cómo contar lo que otra persona dijo.",
        level: "B1",
      }).success,
    ).toBe(true);
  });
  it("rejects an empty summary and an invalid level", () => {
    expect(
      topicDraftSchema.safeParse({ summary: " ", level: "B1" }).success,
    ).toBe(false);
    expect(
      topicDraftSchema.safeParse({ summary: "s", level: "Z9" }).success,
    ).toBe(false);
  });
});

describe("aiExampleSchema", () => {
  it("accepts valid triple", () => {
    expect(
      aiExampleSchema.safeParse({ en: "e", es: "s", note: "n" }).success,
    ).toBe(true);
  });
  it("rejects missing note", () => {
    expect(aiExampleSchema.safeParse({ en: "e", es: "s" }).success).toBe(false);
  });
});

describe("completeStudySchema / studyAverage", () => {
  const ok = { definition: 80, translation: 70, dictation: 90, speaking: 60 };
  it("averages the four tabs rounded", () => {
    expect(studyAverage(ok)).toBe(75);
    expect(
      studyAverage({
        definition: 61,
        translation: 61,
        dictation: 61,
        speaking: 62,
      }),
    ).toBe(61);
  });
  it("accepts an average >= 60", () => {
    expect(completeStudySchema.safeParse({ scores: ok }).success).toBe(true);
    expect(
      completeStudySchema.safeParse({
        scores: {
          definition: 60,
          translation: 60,
          dictation: 60,
          speaking: 60,
        },
      }).success,
    ).toBe(true);
  });
  it("rejects an average < 60 even with one high tab", () => {
    expect(
      completeStudySchema.safeParse({
        scores: {
          definition: 100,
          translation: 40,
          dictation: 40,
          speaking: 40,
        },
      }).success,
    ).toBe(false);
  });
  it("rejects out-of-range scores", () => {
    expect(
      completeStudySchema.safeParse({
        scores: { ...ok, speaking: 101 },
      }).success,
    ).toBe(false);
  });
});

describe("setStudyStatusSchema", () => {
  it("accepts the toggle values mastered / new", () => {
    expect(setStudyStatusSchema.safeParse({ status: "mastered" }).success).toBe(
      true,
    );
    expect(setStudyStatusSchema.safeParse({ status: "new" }).success).toBe(
      true,
    );
  });
  it("rejects unknown statuses", () => {
    expect(setStudyStatusSchema.safeParse({ status: "done" }).success).toBe(
      false,
    );
  });
});

describe("studyDifficultySchema / evaluate difficulty", () => {
  it("accepts beginner / intermediate / hard", () => {
    for (const d of ["beginner", "intermediate", "hard"]) {
      expect(studyDifficultySchema.safeParse(d).success).toBe(true);
    }
  });
  it("rejects unknown difficulties", () => {
    expect(studyDifficultySchema.safeParse("impossible").success).toBe(false);
  });
  it("evaluateExerciseSchema accepts an optional difficulty", () => {
    const base = {
      mode: "definition",
      promptText: "run",
      userAnswer: "correr",
    };
    expect(evaluateExerciseSchema.safeParse(base).success).toBe(true);
    expect(
      evaluateExerciseSchema.safeParse({ ...base, difficulty: "hard" }).success,
    ).toBe(true);
    expect(
      evaluateExerciseSchema.safeParse({ ...base, difficulty: "extreme" })
        .success,
    ).toBe(false);
  });
});

describe("studyRandomQuerySchema", () => {
  it("defaults empty excludeIds and limit 10", () => {
    const r = studyRandomQuerySchema.parse({});
    expect(r.excludeIds).toEqual([]);
    expect(r.limit).toBe(10);
  });
  it("parses comma-separated excludeIds keeping only UUIDs", () => {
    const r = studyRandomQuerySchema.parse({
      excludeIds: `${UUID},nope, 123e4567-e89b-12d3-a456-426614174001 `,
      limit: "5",
      level: "B1",
      category: "all",
    });
    expect(r.excludeIds).toEqual([
      UUID,
      "123e4567-e89b-12d3-a456-426614174001",
    ]);
    expect(r.limit).toBe(5);
    expect(r.level).toBe("B1");
  });
  it("rejects an invalid level and a malformed wordId", () => {
    expect(studyRandomQuerySchema.safeParse({ level: "Z9" }).success).toBe(
      false,
    );
    expect(studyRandomQuerySchema.safeParse({ wordId: "x" }).success).toBe(
      false,
    );
  });
});

describe("aiEvaluationSchema / studyPackSchema", () => {
  it("accepts a grading result and rejects score > 100", () => {
    expect(
      aiEvaluationSchema.safeParse({
        isCorrect: true,
        score: 85,
        explanation: "ok",
      }).success,
    ).toBe(true);
    expect(
      aiEvaluationSchema.safeParse({
        isCorrect: true,
        score: 101,
        explanation: "ok",
      }).success,
    ).toBe(false);
  });
  it("accepts a pack and rejects an unknown direction", () => {
    const pack = {
      translationPrompt: {
        direction: "en-es",
        sentence: "Don't give up.",
        referenceAnswer: "No te rindas.",
      },
      dictationSentence: "Never give up on your dreams.",
      speakingSentence: "He decided to give up smoking.",
    };
    expect(studyPackSchema.safeParse(pack).success).toBe(true);
    expect(
      studyPackSchema.safeParse({
        ...pack,
        translationPrompt: { ...pack.translationPrompt, direction: "fr-es" },
      }).success,
    ).toBe(false);
  });
});

describe("chatReplySchema", () => {
  it("accepts a reply with a correction", () => {
    const r = chatReplySchema.safeParse({
      reply: "Glad to hear that! What did you have for breakfast?",
      correction: {
        wrong: "i m fine",
        better: "I'm fine.",
        tip: "Usa mayúscula en 'I' y el apóstrofe en 'I'm'.",
      },
    });
    expect(r.success).toBe(true);
  });
  it("accepts a reply without a correction", () => {
    expect(
      chatReplySchema.safeParse({
        reply: "Hello! How are you today?",
        correction: null,
      }).success,
    ).toBe(true);
  });
  it("defaults a missing correction to null", () => {
    const r = chatReplySchema.safeParse({ reply: "Hi! What's your name?" });
    expect(r.success && r.data.correction).toBe(null);
  });
  it("degrades a malformed correction to null instead of failing the turn", () => {
    const r = chatReplySchema.safeParse({
      reply: "Nice! Where did you go?",
      correction: { wrong: "", better: "" },
    });
    expect(r.success).toBe(true);
    expect(r.success && r.data.correction).toBe(null);
  });
  it("still requires a reply", () => {
    expect(chatReplySchema.safeParse({ correction: null }).success).toBe(false);
    expect(chatReplySchema.safeParse({ reply: "  " }).success).toBe(false);
  });
});

describe("API response schemas", () => {
  const word = {
    id: UUID,
    term: "give up",
    translation: "rendirse",
    phonetic: null,
    audioUrl: null,
    categoryId: null,
    category: null,
    userId: null,
    level: "A2",
    sortOrder: 0,
    progress: null,
    aiExplanation: null,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  const category = {
    id: UUID,
    slug: "business",
    name: "Negocios",
    description: null,
    icon: null,
    sortOrder: 0,
    wordCount: 2,
  };
  const provider = {
    id: UUID,
    name: "Local",
    baseUrl: "https://example.com/v1",
    model: "model",
    isActive: true,
    hasApiKey: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  const topic = {
    id: UUID,
    slug: "has-vs-have",
    title: "Has vs Have",
    level: "A1",
    summary: null,
    contentAi: null,
    createdByUserId: null,
    canDelete: false,
  };

  it("validates words and study random responses", () => {
    expect(
      wordsResponseSchema.safeParse({
        words: [word],
        total: 1,
        page: 1,
        limit: 50,
      }).success,
    ).toBe(true);
    expect(studyRandomResponseSchema.safeParse({ words: [word] }).success).toBe(
      true,
    );
    expect(
      studyRandomResponseSchema.safeParse({ words: [{ ...word, id: "x" }] })
        .success,
    ).toBe(false);
  });

  it("validates category, topic and provider responses", () => {
    expect(categoriesResponseSchema.safeParse([category]).success).toBe(true);
    expect(topicsResponseSchema.safeParse([topic]).success).toBe(true);
    expect(aiProvidersResponseSchema.safeParse([provider]).success).toBe(true);
    expect(categoriesResponseSchema.safeParse([{ ...category, id: "x" }]).success).toBe(
      false,
    );
  });

  it("validates delete responses", () => {
    expect(deleteWordResponseSchema.safeParse({ success: true }).success).toBe(
      true,
    );
    expect(deleteWordResponseSchema.safeParse({ success: "yes" }).success).toBe(
      false,
    );
    expect(deleteTopicResponseSchema.safeParse({ success: true }).success).toBe(
      true,
    );
    expect(deleteAiProviderResponseSchema.safeParse({ ok: true }).success).toBe(
      true,
    );
    expect(deleteAiProviderResponseSchema.safeParse({ ok: false }).success).toBe(
      false,
    );
  });
});
