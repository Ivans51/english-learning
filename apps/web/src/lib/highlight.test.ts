import { describe, expect, it } from "vitest";
import { splitHighlightedText } from "./highlight";

describe("splitHighlightedText", () => {
  it("splits a case-insensitive match into plain segments", () => {
    expect(
      splitHighlightedText("They had to Give Up on the launch.", "give up"),
    ).toEqual([
      { text: "They had to ", match: false },
      { text: "Give Up", match: true },
      { text: " on the launch.", match: false },
    ]);
  });

  it("highlights every occurrence and treats regex characters literally", () => {
    expect(
      splitHighlightedText("A (test) and another (test).", "(TEST)"),
    ).toEqual([
      { text: "A ", match: false },
      { text: "(test)", match: true },
      { text: " and another ", match: false },
      { text: "(test)", match: true },
      { text: ".", match: false },
    ]);
  });

  it("returns an unhighlighted segment when the target is missing or blank", () => {
    expect(splitHighlightedText("Plain sentence.", "absent")).toEqual([
      { text: "Plain sentence.", match: false },
    ]);
    expect(splitHighlightedText("Plain sentence.", "  ")).toEqual([
      { text: "Plain sentence.", match: false },
    ]);
    expect(splitHighlightedText("", "anything")).toEqual([]);
  });
});
