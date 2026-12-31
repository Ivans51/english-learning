import {
  type LearningItem,
  type LearningItemContext,
  type LearningItemSource,
  type LinguisticMetadata,
  type LinguisticType,
  normalizeTerm,
  type SaveLearningItemInput,
  type UpdateLearningItemInput,
  type VaultMastery,
  type VaultQuery,
  type VaultResponse,
  validateLinguisticMetadata,
} from "@english-learning/shared";
import {
  and,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { getDb } from "../../db";
import { itemContexts, learningItems } from "../../db/schema";
import { HttpError } from "../../lib/errors";

export type LearningItemRow = typeof learningItems.$inferSelect;
export type ItemContextRow = typeof itemContexts.$inferSelect;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function itemNotFound(): HttpError {
  return new HttpError(404, "NOT_FOUND", "Learning item not found");
}

/** Mastery buckets: 0 = new, 1–2 = learning, 3–4 = review, 5 = mastered. */
export function masteryCondition(mastery: VaultMastery): SQL {
  switch (mastery) {
    case "new":
      return eq(learningItems.masteryLevel, 0);
    case "learning":
      return inArray(learningItems.masteryLevel, [1, 2]);
    case "review":
      return inArray(learningItems.masteryLevel, [3, 4]);
    case "mastered":
      return eq(learningItems.masteryLevel, 5);
  }
}

/** Escape LIKE wildcards so user search text is matched literally. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

/** Every Vault condition is scoped by the signed-in user's id. */
export function buildVaultWhere(userId: string, query: VaultQuery): SQL {
  const filters: SQL[] = [eq(learningItems.userId, userId)];
  if (query.status === "active") {
    filters.push(isNull(learningItems.archivedAt));
  } else if (query.status === "archived") {
    filters.push(isNotNull(learningItems.archivedAt));
  }
  if (query.type) filters.push(eq(learningItems.type, query.type));
  if (query.mastery) filters.push(masteryCondition(query.mastery));
  if (query.q) {
    const pattern = `%${escapeLikePattern(query.q)}%`;
    const search = or(
      ilike(learningItems.term, pattern),
      ilike(learningItems.translation, pattern),
    );
    if (search) filters.push(search);
  }
  return and(...filters) as SQL;
}

function serializeContext(row: ItemContextRow): LearningItemContext {
  return {
    id: row.id,
    userId: row.userId,
    itemId: row.itemId,
    sentence: row.sentence,
    translation: row.translation,
    targetSurface: row.targetSurface,
    source: row.source as LearningItemSource,
    createdAt: row.createdAt.toISOString(),
  };
}

export function serializeItem(
  row: LearningItemRow,
  contexts: ItemContextRow[],
): LearningItem {
  return {
    id: row.id,
    term: row.term,
    normalizedTerm: row.normalizedTerm,
    translation: row.translation,
    phonetic: row.phonetic,
    type: row.type as LinguisticType,
    metadata: row.metadata as LinguisticMetadata,
    source: row.source as LearningItemSource,
    srs: {
      masteryLevel: row.masteryLevel,
      intervalDays: row.intervalDays,
      easeFactor: row.easeFactor,
      nextReviewAt: row.nextReviewAt.toISOString(),
      lapseCount: row.lapseCount,
      timesReviewed: row.timesReviewed,
      lastReviewResult: row.lastReviewResult as
        | "again"
        | "hard"
        | "good"
        | "easy"
        | null,
    },
    contexts: contexts.map(serializeContext),
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const candidate = err as {
    code?: unknown;
    cause?: { code?: unknown };
  };
  return candidate.code === "23505" || candidate.cause?.code === "23505";
}

/**
 * Neon HTTP `execute` resolves to a result object with `.rows`; the pg-proxy
 * test driver resolves to the rows array directly. Accept both.
 */
function extractRows(result: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(result)) {
    return result as Array<Record<string, unknown>>;
  }
  if (
    result &&
    typeof result === "object" &&
    Array.isArray((result as { rows?: unknown }).rows)
  ) {
    return (result as { rows: Array<Record<string, unknown>> }).rows;
  }
  return [];
}

export async function fetchContextsByItemIds(
  userId: string,
  itemIds: string[],
): Promise<Map<string, ItemContextRow[]>> {
  const byItem = new Map<string, ItemContextRow[]>();
  if (itemIds.length === 0) return byItem;
  const db = getDb();
  const rows = await db
    .select()
    .from(itemContexts)
    .where(
      and(
        eq(itemContexts.userId, userId),
        inArray(itemContexts.itemId, itemIds),
      ),
    )
    .orderBy(desc(itemContexts.createdAt), desc(itemContexts.id));
  for (const row of rows) {
    const list = byItem.get(row.itemId) ?? [];
    list.push(row);
    byItem.set(row.itemId, list);
  }
  return byItem;
}

async function requireItemRow(
  userId: string,
  id: string,
): Promise<LearningItemRow> {
  if (!isUuid(id)) throw itemNotFound();
  const [row] = await getDb()
    .select()
    .from(learningItems)
    .where(and(eq(learningItems.id, id), eq(learningItems.userId, userId)))
    .limit(1);
  if (!row) throw itemNotFound();
  return row;
}

async function hydrateItem(
  userId: string,
  row: LearningItemRow,
): Promise<LearningItem> {
  const contexts = await fetchContextsByItemIds(userId, [row.id]);
  return serializeItem(row, contexts.get(row.id) ?? []);
}

/** GET /api/learning-items — paginated, filtered, user-scoped Vault list. */
export async function listVault(
  userId: string,
  query: VaultQuery,
): Promise<VaultResponse> {
  const db = getDb();
  const where = buildVaultWhere(userId, query);
  const [countRow] = await db
    .select({ total: count() })
    .from(learningItems)
    .where(where);
  const total = Number(countRow?.total ?? 0);

  const rows = await db
    .select()
    .from(learningItems)
    .where(where)
    .orderBy(
      desc(learningItems.updatedAt),
      desc(learningItems.createdAt),
      desc(learningItems.id),
    )
    .limit(query.limit)
    .offset((query.page - 1) * query.limit);

  const contextsByItem = await fetchContextsByItemIds(
    userId,
    rows.map((row) => row.id),
  );
  return {
    items: rows.map((row) =>
      serializeItem(row, contextsByItem.get(row.id) ?? []),
    ),
    total,
    page: query.page,
    limit: query.limit,
  };
}

/** GET /api/learning-items/:id — one user-owned item with all contexts. */
export async function getLearningItem(
  userId: string,
  id: string,
): Promise<LearningItem> {
  const row = await requireItemRow(userId, id);
  return hydrateItem(userId, row);
}

/**
 * POST /api/learning-items — upsert by `(user_id, normalized_term, type)`.
 * Existing rows keep their content/SRS/source and are only unarchived; the
 * optional context is inserted (deduped by normalized sentence) in the same
 * atomic data-modifying CTE statement.
 */
export async function saveLearningItem(
  userId: string,
  input: SaveLearningItemInput,
): Promise<LearningItem> {
  const db = getDb();
  const normalizedTerm = normalizeTerm(input.term);
  const metadataJson = JSON.stringify(input.metadata ?? {});
  const context = input.context;
  const contextCte = context
    ? sql`, inserted_context AS (
        INSERT INTO item_contexts (
          user_id, item_id, sentence, translation, target_surface, source
        )
        SELECT
          ${userId}, upserted.id, ${context.sentence},
          ${context.translation ?? null}, ${context.targetSurface}, ${input.source}
        FROM upserted
        ON CONFLICT DO NOTHING
        RETURNING id
      )`
    : sql``;

  const result = await db.execute(sql`
    WITH upserted AS (
      INSERT INTO learning_items (
        user_id, term, normalized_term, translation, phonetic, type, metadata, source
      )
      VALUES (
        ${userId}, ${input.term}, ${normalizedTerm}, ${input.translation},
        ${input.phonetic ?? null}, ${input.type}, ${metadataJson}::jsonb, ${input.source}
      )
      ON CONFLICT (user_id, normalized_term, type)
      DO UPDATE SET archived_at = NULL, updated_at = now()
      RETURNING *
    )${contextCte}
    SELECT id FROM upserted
  `);
  const savedId = extractRows(result)[0]?.id;
  if (typeof savedId !== "string") {
    throw new HttpError(500, "INTERNAL", "Could not save learning item");
  }
  return getLearningItem(userId, savedId);
}

/** PATCH /api/learning-items/:id — edit fields, normalize term, validate merged metadata. */
export async function updateLearningItem(
  userId: string,
  id: string,
  input: UpdateLearningItemInput,
): Promise<LearningItem> {
  const existing = await requireItemRow(userId, id);
  const effectiveType = (input.type ?? existing.type) as LinguisticType;
  const effectiveMetadata = (input.metadata ??
    existing.metadata) as LinguisticMetadata;
  const issues = validateLinguisticMetadata(effectiveType, effectiveMetadata);
  if (issues.length > 0) {
    throw new HttpError(400, "VALIDATION_ERROR", issues.join("; "));
  }

  const patch: Partial<typeof learningItems.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (input.term !== undefined) {
    patch.term = input.term;
    patch.normalizedTerm = normalizeTerm(input.term);
  }
  if (input.translation !== undefined) patch.translation = input.translation;
  if (input.phonetic !== undefined) patch.phonetic = input.phonetic;
  if (input.type !== undefined) patch.type = input.type;
  if (input.metadata !== undefined) patch.metadata = input.metadata;

  try {
    const [updated] = await getDb()
      .update(learningItems)
      .set(patch)
      .where(and(eq(learningItems.id, id), eq(learningItems.userId, userId)))
      .returning();
    if (!updated) throw itemNotFound();
    return hydrateItem(userId, updated);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    if (isUniqueViolation(err)) {
      throw new HttpError(409, "ITEM_EXISTS", "Item already exists");
    }
    throw err;
  }
}

/** POST /api/learning-items/:id/archive — archive or restore. */
export async function setLearningItemArchived(
  userId: string,
  id: string,
  archived: boolean,
): Promise<LearningItem> {
  if (!isUuid(id)) throw itemNotFound();
  const now = new Date();
  const [updated] = await getDb()
    .update(learningItems)
    .set({ archivedAt: archived ? now : null, updatedAt: now })
    .where(and(eq(learningItems.id, id), eq(learningItems.userId, userId)))
    .returning();
  if (!updated) throw itemNotFound();
  return hydrateItem(userId, updated);
}

/** DELETE /api/learning-items/:id — permanently remove a user-owned item. */
export async function deleteLearningItem(
  userId: string,
  id: string,
): Promise<void> {
  if (!isUuid(id)) throw itemNotFound();
  const [removed] = await getDb()
    .delete(learningItems)
    .where(and(eq(learningItems.id, id), eq(learningItems.userId, userId)))
    .returning({ id: learningItems.id });
  if (!removed) throw itemNotFound();
}
