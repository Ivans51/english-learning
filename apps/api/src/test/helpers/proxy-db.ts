import { drizzle } from "drizzle-orm/pg-proxy";
import * as schema from "../../db/schema";

export interface ProxyCall {
  sql: string;
  params: unknown[];
  method: "all" | "execute";
}

export type ProxyResponder = (
  call: ProxyCall,
) => unknown[] | Promise<unknown[]>;

export interface ProxyDb {
  db: ReturnType<typeof drizzle<typeof schema>>;
  calls: ProxyCall[];
}

/**
 * Real Drizzle query builder backed by the pg-proxy driver: SQL is compiled by
 * Drizzle and recorded, while responses are supplied deterministically by the
 * test (no network, no database).
 */
export function createProxyDb(respond: ProxyResponder): ProxyDb {
  const calls: ProxyCall[] = [];
  const db = drizzle<typeof schema>(
    async (sql, params, method) => {
      const call: ProxyCall = {
        sql,
        params: params as unknown[],
        method: method === "all" ? "all" : "execute",
      };
      calls.push(call);
      return { rows: await respond(call) };
    },
    { schema },
  );
  return { db, calls };
}

export interface FakeItemRow {
  id: string;
  userId: string;
  term: string;
  normalizedTerm: string;
  translation: string;
  phonetic: string | null;
  type: string;
  metadata: Record<string, unknown>;
  source: string;
  nextReviewAt: Date;
  intervalDays: number;
  easeFactor: number;
  masteryLevel: number;
  lapseCount: number;
  lastReviewResult: string | null;
  timesReviewed: number;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export function makeItemRow(overrides: Partial<FakeItemRow> = {}): FakeItemRow {
  const now = new Date("2026-12-31T12:00:00.000Z");
  return {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    userId: "11111111-1111-4111-8111-111111111111",
    term: "give up",
    normalizedTerm: "give up",
    translation: "rendirse",
    phonetic: "/ɡɪv ʌp/",
    type: "PHRASAL_VERB",
    metadata: { baseVerb: "give", separable: true },
    source: "manual",
    nextReviewAt: new Date("2027-01-02T12:00:00.000Z"),
    intervalDays: 3,
    easeFactor: 2.5,
    masteryLevel: 2,
    lapseCount: 0,
    lastReviewResult: "good",
    timesReviewed: 2,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

/** Row values in the exact column order Drizzle selects/returns for learning_items. */
export function itemValues(row: FakeItemRow): unknown[] {
  return [
    row.id,
    row.userId,
    row.term,
    row.normalizedTerm,
    row.translation,
    row.phonetic,
    row.type,
    row.metadata,
    row.source,
    row.nextReviewAt,
    row.intervalDays,
    row.easeFactor,
    row.masteryLevel,
    row.lapseCount,
    row.lastReviewResult,
    row.timesReviewed,
    row.archivedAt,
    row.createdAt,
    row.updatedAt,
  ];
}

export interface FakeContextRow {
  id: string;
  userId: string;
  itemId: string;
  sentence: string;
  translation: string | null;
  targetSurface: string;
  source: string;
  createdAt: Date;
}

export function makeContextRow(
  overrides: Partial<FakeContextRow> = {},
): FakeContextRow {
  return {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    userId: "11111111-1111-4111-8111-111111111111",
    itemId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    sentence: "The team had to give up on the launch.",
    translation: "El equipo tuvo que abandonar el lanzamiento.",
    targetSurface: "give up",
    source: "manual",
    createdAt: new Date("2026-12-31T12:00:00.000Z"),
    ...overrides,
  };
}

/** Row values in the exact column order Drizzle selects for item_contexts. */
export function contextValues(row: FakeContextRow): unknown[] {
  return [
    row.id,
    row.userId,
    row.itemId,
    row.sentence,
    row.translation,
    row.targetSurface,
    row.source,
    row.createdAt,
  ];
}

export const TEST_USER_ID = "11111111-1111-4111-8111-111111111111";
export const OTHER_USER_ID = "22222222-2222-4222-8222-222222222222";

export interface FakeProviderRow {
  id: string;
  userId: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function makeProviderRow(
  overrides: Partial<FakeProviderRow> = {},
): FakeProviderRow {
  const now = new Date("2026-12-31T12:00:00.000Z");
  return {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    userId: TEST_USER_ID,
    name: "Custom provider",
    baseUrl: "https://provider.example/v1",
    apiKey: "secret-key",
    model: "custom-model",
    isActive: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

/** Row values in the exact column order Drizzle selects from ai_providers. */
export function providerValues(row: FakeProviderRow): unknown[] {
  return [
    row.id,
    row.userId,
    row.name,
    row.baseUrl,
    row.apiKey,
    row.model,
    row.isActive,
    row.createdAt,
    row.updatedAt,
  ];
}

export function isProviderSelect(call: ProxyCall): boolean {
  return (
    call.method === "all" &&
    call.sql.toLowerCase().includes('from "ai_providers"')
  );
}

/**
 * Simulates the provider lookup: only rows whose user_id is bound in the query
 * params and that are active are returned. A query missing the user_id filter
 * therefore returns nothing and the isolation test fails.
 */
export function respondProviderSelect(
  call: ProxyCall,
  rows: FakeProviderRow[],
): unknown[] {
  const sql = call.sql.toLowerCase();
  if (!sql.includes('"ai_providers"."user_id"')) return [];
  const includeInactive = !sql.includes('"ai_providers"."is_active"');
  return rows
    .filter(
      (row) =>
        call.params.includes(row.userId) && (includeInactive || row.isActive),
    )
    .map(providerValues);
}
