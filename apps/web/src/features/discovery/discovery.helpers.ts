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

export const SEEN_TERMS_LIMIT = 80;
const SEEN_TERMS_STORAGE_PREFIX = "english-learning:discovery:seen";

export interface SeenTermsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function discoverySeenTermsStorageKey(
  userId: string,
  type: LinguisticType,
): string {
  return `${SEEN_TERMS_STORAGE_PREFIX}:${userId}:${type}`;
}

function defaultSeenTermsStorage(): SeenTermsStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Case-insensitive dedupe that keeps the most recent occurrences and caps the list. */
export function normalizeSeenTerms(
  terms: readonly string[],
  limit = SEEN_TERMS_LIMIT,
): string[] {
  const cap = Math.max(1, Math.floor(limit));
  const seen = new Set<string>();
  const result: string[] = [];
  for (let index = terms.length - 1; index >= 0; index -= 1) {
    const term = terms[index]?.trim();
    if (!term) continue;
    const key = normalizeTerm(term);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(term);
    if (result.length >= cap) break;
  }
  return result.reverse();
}

/** Reads the persisted seen terms for one user and linguistic type. */
export function readSeenTerms(
  userId: string | null | undefined,
  type: LinguisticType,
  storage?: SeenTermsStorage | null,
): string[] {
  if (!userId) return [];
  const target = storage === undefined ? defaultSeenTermsStorage() : storage;
  if (!target) return [];
  try {
    const raw = target.getItem(discoverySeenTermsStorageKey(userId, type));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeSeenTerms(
      parsed.filter((term): term is string => typeof term === "string"),
    );
  } catch {
    return [];
  }
}

/** Persists a lightweight seen-terms list, returning the normalized value. */
export function writeSeenTerms(
  userId: string | null | undefined,
  type: LinguisticType,
  terms: readonly string[],
  storage?: SeenTermsStorage | null,
): string[] {
  const normalized = normalizeSeenTerms(terms);
  if (!userId) return normalized;
  const target = storage === undefined ? defaultSeenTermsStorage() : storage;
  if (!target) return normalized;
  try {
    target.setItem(
      discoverySeenTermsStorageKey(userId, type),
      JSON.stringify(normalized),
    );
  } catch {
    // Storage can be full or blocked; discovery still works without it.
  }
  return normalized;
}

export function mergeSeenTerms(
  existing: readonly string[],
  next: readonly string[],
  limit = SEEN_TERMS_LIMIT,
): string[] {
  return normalizeSeenTerms([...existing, ...next], limit);
}

/** Appends newly generated terms and persists the capped seen list. */
export function rememberSeenTerms(
  userId: string | null | undefined,
  type: LinguisticType,
  newTerms: readonly string[],
  storage?: SeenTermsStorage | null,
): string[] {
  const existing = readSeenTerms(userId, type, storage);
  return writeSeenTerms(
    userId,
    type,
    mergeSeenTerms(existing, newTerms),
    storage,
  );
}

export function clearSeenTerms(
  userId: string | null | undefined,
  type: LinguisticType,
  storage?: SeenTermsStorage | null,
): void {
  if (!userId) return;
  const target = storage === undefined ? defaultSeenTermsStorage() : storage;
  if (!target) return;
  try {
    target.removeItem(discoverySeenTermsStorageKey(userId, type));
  } catch {
    // Ignore unavailable storage.
  }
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
