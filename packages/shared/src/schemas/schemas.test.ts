import { describe, expect, it } from "vitest";
import {
  aiExampleSchema,
  categorySchema,
  createWordSchema,
  generateTopicSchema,
  levelSchema,
  topicContentSchema,
  topicDraftSchema,
  topicSchema,
  updateProfileSchema,
  userSchema,
  wordExplanationSchema,
  wordsQuerySchema,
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
