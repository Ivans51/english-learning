import {
  type DiscoveryResponseCard,
  type LinguisticType,
  normalizeTerm,
  type SaveLearningItemInput,
} from "@english-learning/shared";

/** All ten linguistic types in the same order as the shared contract. */
export const DISCOVERY_TYPES: LinguisticType[] = [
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
];

export const DISCOVERY_QUICK_TOPICS = [
  "everyday",
  "work",
  "tech",
  "movies",
  "travel",
  "gaming",
] as const;

export type DiscoveryQuickTopic = (typeof DISCOVERY_QUICK_TOPICS)[number];

export type DiscoveryCardStatus = "pending" | "saved" | "known" | "skipped";

export type DiscoveryCardStatuses = Record<string, DiscoveryCardStatus>;

export interface DiscoverySummary {
  saved: number;
  known: number;
  skipped: number;
  triaged: number;
  total: number;
  isComplete: boolean;
}

/** Stable normalized key for a generated card (server ids are for React keys). */
export function discoveryTermKey(
  card: Pick<DiscoveryResponseCard, "term" | "type">,
): string {
  return `${normalizeTerm(card.term)}::${card.type}`;
}

export function initialDiscoveryStatuses(
  cards: DiscoveryResponseCard[],
): DiscoveryCardStatuses {
  const statuses: DiscoveryCardStatuses = {};
  for (const card of cards) statuses[card.id] = "pending";
  return statuses;
}

/** Applies a triage action once; terminal statuses never get overwritten. */
export function triageDiscoveryCard(
  statuses: DiscoveryCardStatuses,
  cardId: string,
  status: Exclude<DiscoveryCardStatus, "pending">,
): DiscoveryCardStatuses {
  const current = statuses[cardId];
  if (current && current !== "pending") return statuses;
  return { ...statuses, [cardId]: status };
}

/**
 * Index of the next pending card after `fromIndex`, wrapping around.
 * Returns `null` once every card has been triaged.
 */
export function nextPendingCardIndex(
  cards: DiscoveryResponseCard[],
  statuses: DiscoveryCardStatuses,
  fromIndex: number,
): number | null {
  const total = cards.length;
  if (total === 0) return null;
  const normalizedFrom = ((fromIndex % total) + total) % total;
  for (let offset = 1; offset <= total; offset += 1) {
    const index = (normalizedFrom + offset) % total;
    const card = cards[index];
    if (card && (statuses[card.id] ?? "pending") === "pending") return index;
  }
  return null;
}

export function summarizeDiscovery(
  cards: DiscoveryResponseCard[],
  statuses: DiscoveryCardStatuses,
): DiscoverySummary {
  let saved = 0;
  let known = 0;
  let skipped = 0;
  for (const card of cards) {
    const status = statuses[card.id] ?? "pending";
    if (status === "saved") saved += 1;
    else if (status === "known") known += 1;
    else if (status === "skipped") skipped += 1;
  }
  const total = cards.length;
  const triaged = saved + known + skipped;
  return {
    saved,
    known,
    skipped,
    triaged,
    total,
    isComplete: total > 0 && triaged === total,
  };
}

/** Payload for one-card Save from Discovery to the existing Vault endpoint. */
export function buildDiscoverySaveInput(
  card: DiscoveryResponseCard,
): SaveLearningItemInput {
  const pronunciation = card.metadata.pronunciation;
  return {
    term: card.term,
    translation: card.translation,
    type: card.type,
    phonetic: typeof pronunciation === "string" ? pronunciation : null,
    metadata: card.metadata,
    source: "discovery",
    context: card.context,
  };
}
