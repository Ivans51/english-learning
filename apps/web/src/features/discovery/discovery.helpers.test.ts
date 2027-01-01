import type {
  DiscoveryResponse,
  DiscoveryResponseCard,
} from "@english-learning/shared";
import type { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import {
  invalidateLearningData,
  studyQueueQueryKey,
  vaultQueryKey,
} from "@/features/vault/hooks/useVault";
import {
  buildDiscoverySaveInput,
  clearSeenTerms,
  DISCOVERY_TYPES,
  discoverySeenTermsStorageKey,
  discoveryTermKey,
  initialDiscoveryStatuses,
  mergeSeenTerms,
  nextPendingCardIndex,
  normalizeSeenTerms,
  readSeenTerms,
  rememberSeenTerms,
  SEEN_TERMS_LIMIT,
  type SeenTermsStorage,
  summarizeDiscovery,
  triageDiscoveryCard,
  writeSeenTerms,
} from "./discovery.helpers";

const card: DiscoveryResponseCard = {
  id: "00000000-0000-4000-8000-000000000001",
  type: "PHRASAL_VERB",
  term: "Give   UP",
  translation: "rendirse",
  context: {
    sentence: "They had to give up on the launch.",
    translation: "Tuvieron que rendirse en el lanzamiento.",
    targetSurface: "give up",
  },
  metadata: {
    baseVerb: "give",
    pronunciation: "/ɡɪv ʌp/",
    notes: "Separable when the object is a pronoun.",
  },
  hint: "Stop trying.",
};

function makeDeck(): DiscoveryResponse["cards"] {
  return Array.from({ length: 5 }, (_, index) => ({
    ...card,
    id: `00000000-0000-4000-8000-00000000000${index}`,
    term: `term ${index}`,
  }));
}

describe("discoveryTermKey", () => {
  it("normalizes case, whitespace and apostrophes with the type", () => {
    expect(discoveryTermKey(card)).toBe("give up::PHRASAL_VERB");
    expect(discoveryTermKey({ term: "Don’t", type: "CONTRACTION" })).toBe(
      "don't::CONTRACTION",
    );
  });

  it("exposes all ten linguistic types", () => {
    expect(DISCOVERY_TYPES).toHaveLength(10);
    expect(new Set(DISCOVERY_TYPES).size).toBe(10);
  });
});

describe("triage helpers", () => {
  it("starts every card pending and counts saved/known/skipped", () => {
    const deck = makeDeck();
    let statuses = initialDiscoveryStatuses(deck);
    expect(summarizeDiscovery(deck, statuses)).toEqual({
      saved: 0,
      known: 0,
      skipped: 0,
      triaged: 0,
      total: 5,
      isComplete: false,
    });

    const [first, second, third, fourth, fifth] = deck;
    if (!first || !second || !third || !fourth || !fifth) {
      throw new Error("expected five cards");
    }
    statuses = triageDiscoveryCard(statuses, first.id, "saved");
    statuses = triageDiscoveryCard(statuses, second.id, "known");
    statuses = triageDiscoveryCard(statuses, third.id, "skipped");
    statuses = triageDiscoveryCard(statuses, fourth.id, "known");
    statuses = triageDiscoveryCard(statuses, fifth.id, "saved");

    expect(summarizeDiscovery(deck, statuses)).toEqual({
      saved: 2,
      known: 2,
      skipped: 1,
      triaged: 5,
      total: 5,
      isComplete: true,
    });
  });

  it("does not overwrite a terminal triage state", () => {
    const statuses = { "card-1": "saved" as const };
    expect(triageDiscoveryCard(statuses, "card-1", "skipped")).toBe(statuses);
    expect(triageDiscoveryCard(statuses, "card-1", "known")).toBe(statuses);
  });

  it("finds the next pending card and wraps around the deck", () => {
    const deck = makeDeck();
    let statuses = initialDiscoveryStatuses(deck);
    expect(nextPendingCardIndex(deck, statuses, 0)).toBe(1);

    statuses = triageDiscoveryCard(statuses, deck[0]?.id ?? "", "saved");
    statuses = triageDiscoveryCard(statuses, deck[1]?.id ?? "", "known");
    expect(nextPendingCardIndex(deck, statuses, 1)).toBe(2);
    expect(nextPendingCardIndex(deck, statuses, 4)).toBe(2);

    for (const card of deck) {
      statuses = triageDiscoveryCard(statuses, card.id, "skipped");
    }
    expect(nextPendingCardIndex(deck, statuses, 0)).toBeNull();
    expect(nextPendingCardIndex([], statuses, 0)).toBeNull();
  });
});

describe("buildDiscoverySaveInput", () => {
  it("maps a discovery card to the Vault save payload with source discovery", () => {
    expect(buildDiscoverySaveInput(card)).toEqual({
      term: "Give   UP",
      translation: "rendirse",
      type: "PHRASAL_VERB",
      phonetic: "/ɡɪv ʌp/",
      metadata: card.metadata,
      source: "discovery",
      context: card.context,
    });
  });

  it("stores a null phonetic when metadata has no pronunciation and omits hint", () => {
    const withoutPronunciation = {
      ...card,
      metadata: { baseVerb: "give" },
    };
    const input = buildDiscoverySaveInput(withoutPronunciation);
    expect(input.phonetic).toBeNull();
    expect(input).not.toHaveProperty("hint");
  });
});

function memoryStorage(): SeenTermsStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

describe("seen terms persistence", () => {
  it("dedupes case-insensitively, keeps recent terms and caps at 80", () => {
    expect(
      normalizeSeenTerms([" Give Up ", "give up", "actual", "ACTUAL", ""]),
    ).toEqual(["give up", "ACTUAL"]);
    const many = Array.from({ length: 100 }, (_, index) => `term ${index}`);
    const capped = normalizeSeenTerms(many);
    expect(capped).toHaveLength(SEEN_TERMS_LIMIT);
    expect(capped[0]).toBe("term 20");
    expect(capped.at(-1)).toBe("term 99");
    expect(mergeSeenTerms(["give up"], ["GIVE UP", "actual"])).toEqual([
      "GIVE UP",
      "actual",
    ]);
  });

  it("stores seen terms per user and type without persisting card content", () => {
    const storage = memoryStorage();
    expect(readSeenTerms("user-1", "VOCAB", storage)).toEqual([]);
    expect(readSeenTerms("", "VOCAB", storage)).toEqual([]);

    expect(
      rememberSeenTerms("user-1", "VOCAB", ["give up", "actual"], storage),
    ).toEqual(["give up", "actual"]);
    expect(
      rememberSeenTerms("user-1", "VOCAB", ["GIVE UP", "new term"], storage),
    ).toEqual(["actual", "GIVE UP", "new term"]);
    expect(readSeenTerms("user-1", "VOCAB", storage)).toEqual([
      "actual",
      "GIVE UP",
      "new term",
    ]);
    expect(readSeenTerms("user-1", "IDIOM", storage)).toEqual([]);
    expect(readSeenTerms("user-2", "VOCAB", storage)).toEqual([]);

    const key = discoverySeenTermsStorageKey("user-1", "VOCAB");
    expect(key).toContain("user-1");
    expect(key).toContain("VOCAB");
    expect(storage.getItem(key)).toBe(
      JSON.stringify(["actual", "GIVE UP", "new term"]),
    );

    writeSeenTerms("user-1", "IDIOM", ["break the ice"], storage);
    expect(readSeenTerms("user-1", "IDIOM", storage)).toEqual([
      "break the ice",
    ]);

    clearSeenTerms("user-1", "VOCAB", storage);
    expect(readSeenTerms("user-1", "VOCAB", storage)).toEqual([]);
    expect(readSeenTerms("user-1", "IDIOM", storage)).toEqual([
      "break the ice",
    ]);
  });

  it("ignores malformed or unavailable storage", () => {
    const storage = memoryStorage();
    storage.setItem(discoverySeenTermsStorageKey("user-1", "VOCAB"), "{bad");
    expect(readSeenTerms("user-1", "VOCAB", storage)).toEqual([]);
    storage.setItem(
      discoverySeenTermsStorageKey("user-1", "VOCAB"),
      JSON.stringify(["ok", 42, null]),
    );
    expect(readSeenTerms("user-1", "VOCAB", storage)).toEqual(["ok"]);
    expect(readSeenTerms("user-1", "VOCAB", null)).toEqual([]);
  });
});

describe("discovery save invalidation", () => {
  it("invalidates Vault and the user-scoped study queue", () => {
    const invalidateQueries = vi.fn();
    invalidateLearningData(
      { invalidateQueries } as unknown as QueryClient,
      "user-1",
    );
    expect(vaultQueryKey("user-1")).toEqual(["vault", "user-1"]);
    expect(studyQueueQueryKey("user-1")).toEqual(["study", "queue", "user-1"]);
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["vault", "user-1"],
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["study", "queue", "user-1"],
    });
  });
});
