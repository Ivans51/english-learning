import { describe, expect, it } from "vitest";
import {
  describeNextReview,
  draftToMetadata,
  formatReviewDate,
  isMetadataFieldRequired,
  masteryBand,
  metadataEntries,
  metadataFieldsForType,
  metadataInputKind,
  metadataToDraft,
  missingRequiredMetadata,
  summarizeMetadata,
} from "./vault.helpers";

describe("masteryBand", () => {
  it("maps SRS levels to the SQL mastery bands", () => {
    expect(masteryBand(0)).toBe("new");
    expect(masteryBand(1)).toBe("learning");
    expect(masteryBand(2)).toBe("learning");
    expect(masteryBand(3)).toBe("review");
    expect(masteryBand(4)).toBe("review");
    expect(masteryBand(5)).toBe("mastered");
  });
});

describe("metadata field helpers", () => {
  it("lists required metadata first, then type-relevant optional fields", () => {
    expect(metadataFieldsForType("VOCAB")).toEqual([
      "partOfSpeech",
      "pronunciation",
      "register",
      "notes",
    ]);
    expect(metadataFieldsForType("PHRASAL_VERB")).toEqual([
      "baseVerb",
      "separable",
      "formalEquivalent",
      "pronunciation",
      "notes",
    ]);
    expect(metadataFieldsForType("COMPOUND_OR_BLEND")).toEqual([
      "components",
      "formation",
      "pronunciation",
      "notes",
    ]);
    for (const fields of [
      metadataFieldsForType("VOCAB"),
      metadataFieldsForType("IDIOM"),
      metadataFieldsForType("TAG_QUESTION"),
    ]) {
      expect(new Set(fields).size).toBe(fields.length);
    }
  });

  it("distinguishes required fields per type", () => {
    expect(isMetadataFieldRequired("VOCAB", "partOfSpeech")).toBe(true);
    expect(isMetadataFieldRequired("VOCAB", "register")).toBe(false);
    expect(isMetadataFieldRequired("IDIOM", "literalMeaning")).toBe(true);
    expect(isMetadataFieldRequired("IDIOM", "figurativeMeaning")).toBe(true);
    expect(isMetadataFieldRequired("FALSE_FRIEND", "trapMeaning")).toBe(true);
    expect(isMetadataFieldRequired("FALSE_FRIEND", "actualMeaning")).toBe(true);
  });

  it("picks the right input kind for each metadata field", () => {
    expect(metadataInputKind("separable")).toBe("boolean");
    expect(metadataInputKind("components")).toBe("list");
    expect(metadataInputKind("notes")).toBe("textarea");
    expect(metadataInputKind("partOfSpeech")).toBe("text");
  });
});

describe("metadataEntries", () => {
  it("returns non-empty entries and skips blank strings", () => {
    expect(
      metadataEntries({
        partOfSpeech: " noun ",
        pronunciation: "   ",
        register: "informal",
        separable: true,
        notes: "  ",
      }),
    ).toEqual([
      { key: "partOfSpeech", value: "noun" },
      { key: "register", value: "informal" },
      { key: "separable", value: true },
    ]);
  });

  it("keeps boolean false and component lists", () => {
    expect(
      metadataEntries({
        separable: false,
        components: ["news", "paper"],
      }),
    ).toEqual([
      { key: "separable", value: false },
      { key: "components", value: ["news", "paper"] },
    ]);
  });
});

describe("summarizeMetadata", () => {
  it("keeps only type-relevant fields and hides notes behind extras", () => {
    const summary = summarizeMetadata("PHRASAL_VERB", {
      partOfSpeech: "phrasal verb",
      baseVerb: "give",
      separable: true,
      formalEquivalent: "surrender",
      components: ["give", "up"],
      formation: "verb + particle",
      pronunciation: "/ɡɪv ʌp/",
      notes: "Common in speech.",
    });

    expect(summary.highlights).toEqual([]);
    expect(summary.inline).toEqual([
      { key: "baseVerb", value: "give" },
      { key: "separable", value: true },
      { key: "formalEquivalent", value: "surrender" },
      { key: "pronunciation", value: "/ɡɪv ʌp/" },
    ]);
    expect(summary.extras).toEqual([
      { key: "notes", value: "Common in speech." },
    ]);
  });

  it("promotes idiom layers and false-friend contrast to highlights", () => {
    const idiom = summarizeMetadata("IDIOM", {
      literalMeaning: "Break ice",
      figurativeMeaning: "Start a conversation",
      register: "informal",
      notes: "Friendly.",
    });
    expect(idiom.highlights).toEqual([
      { key: "literalMeaning", value: "Break ice" },
      { key: "figurativeMeaning", value: "Start a conversation" },
    ]);
    expect(idiom.inline).toEqual([{ key: "register", value: "informal" }]);
    expect(idiom.extras).toEqual([{ key: "notes", value: "Friendly." }]);

    const falseFriend = summarizeMetadata("FALSE_FRIEND", {
      trapMeaning: "embarrassed",
      actualMeaning: "pregnant",
    });
    expect(falseFriend.highlights).toEqual([
      { key: "trapMeaning", value: "embarrassed" },
      { key: "actualMeaning", value: "pregnant" },
    ]);
  });

  it("shows fullForm as the highlight for reductions and contractions", () => {
    expect(
      summarizeMetadata("REDUCTION", { fullForm: "going to" }).highlights,
    ).toEqual([{ key: "fullForm", value: "going to" }]);
    expect(
      summarizeMetadata("CONTRACTION", { fullForm: "do not" }).highlights,
    ).toEqual([{ key: "fullForm", value: "do not" }]);
  });
});

describe("metadata draft conversion", () => {
  it("converts stored metadata into string-only form values", () => {
    expect(
      metadataToDraft({
        partOfSpeech: "noun",
        separable: false,
        components: ["news", "paper"],
        register: "informal",
      }),
    ).toEqual({
      partOfSpeech: "noun",
      separable: "false",
      components: "news, paper",
      register: "informal",
    });
  });

  it("converts draft strings back into typed metadata", () => {
    expect(
      draftToMetadata({
        partOfSpeech: " noun ",
        separable: "true",
        components: " news, paper , ",
        register: "   ",
        notes: "  ",
      }),
    ).toEqual({
      partOfSpeech: "noun",
      separable: true,
      components: ["news", "paper"],
    });
  });

  it("parses false booleans and ignores invalid ones", () => {
    expect(draftToMetadata({ separable: "false" })).toEqual({
      separable: false,
    });
    expect(draftToMetadata({ separable: "maybe" })).toEqual({});
  });

  it("reports missing required metadata in schema order", () => {
    expect(
      missingRequiredMetadata("IDIOM", {
        literalMeaning: "  ",
        figurativeMeaning: "",
      }),
    ).toEqual(["literalMeaning", "figurativeMeaning"]);
    expect(
      missingRequiredMetadata("IDIOM", {
        literalMeaning: "literal",
        figurativeMeaning: "figurative",
      }),
    ).toEqual([]);
  });
});

describe("describeNextReview", () => {
  const now = new Date(2026, 11, 31, 12, 0, 0);

  it("marks past and current timestamps as due", () => {
    expect(describeNextReview(new Date(2026, 11, 30, 8), now).kind).toBe("due");
    expect(describeNextReview(now, now).kind).toBe("due");
    expect(
      describeNextReview("2026-12-30T08:00:00.000Z", new Date(2027, 0, 2)).kind,
    ).toBe("due");
  });

  it("classifies later today, tomorrow, and future days", () => {
    const today = describeNextReview(new Date(2026, 11, 31, 18), now);
    expect(today.kind).toBe("today");
    expect(today.days).toBe(0);

    const tomorrow = describeNextReview(new Date(2027, 0, 1, 9), now);
    expect(tomorrow.kind).toBe("tomorrow");
    expect(tomorrow.days).toBe(1);

    const later = describeNextReview(new Date(2027, 0, 3, 9), now);
    expect(later.kind).toBe("inDays");
    expect(later.days).toBe(3);
  });
});

describe("formatReviewDate", () => {
  it("formats a date in the requested locale", () => {
    const date = new Date(2027, 0, 15);
    expect(formatReviewDate(date, "en")).toBe("Jan 15, 2027");
    expect(formatReviewDate(date, "es")).toMatch(/2027/);
  });
});
