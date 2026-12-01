import type {
  CreateWordInput,
  Level,
  Word,
  WordsQuery,
} from "@english-learning/shared";
import { levelSchema } from "@english-learning/shared";
import { and, asc, eq, ilike, isNull, or, type SQL, sql } from "drizzle-orm";
import { getDb } from "../../db";
import { categories, words } from "../../db/schema";
import { HttpError } from "../../lib/errors";
import { generateWordExplanation } from "../ai/ai.service";
import type { UserRow } from "../users/users.service";

type WordRow = typeof words.$inferSelect;
type CategoryRow = typeof categories.$inferSelect;

const toLevel = (value: string): Level =>
  levelSchema.safeParse(value).success ? (value as Level) : "A1";

/** Global words are for everyone; a user's own words are theirs alone. */
const canSee = (row: WordRow, userId: string) =>
  row.userId === null || row.userId === userId;

/** `%` and `_` are LIKE wildcards — escape them so a search stays literal. */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

function toPublicWord(row: WordRow, category: CategoryRow | null): Word {
  return {
    id: row.id,
    term: row.term,
    translation: row.translation,
    phonetic: row.phonetic,
    audioUrl: row.audioUrl,
    categoryId: row.categoryId,
    category: category
      ? {
          id: category.id,
          slug: category.slug,
          name: category.name,
          description: category.description,
        }
      : null,
    userId: row.userId,
    aiExplanation: row.aiExplanation ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

async function findWordWithCategory(id: string) {
  const [row] = await getDb()
    .select({ word: words, category: categories })
    .from(words)
    .leftJoin(categories, eq(words.categoryId, categories.id))
    .where(eq(words.id, id));
  return row ?? null;
}

/** Words the caller may see, optionally narrowed by category slug and search. */
export async function listWords(
  user: UserRow,
  query: WordsQuery,
): Promise<Word[]> {
  const db = getDb();
  const conditions: (SQL | undefined)[] = [
    or(isNull(words.userId), eq(words.userId, user.id)),
  ];

  if (query.category) {
    const [category] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.slug, query.category));
    if (!category) return []; // unknown filter narrows to nothing, it is not an error
    conditions.push(eq(words.categoryId, category.id));
  }

  if (query.q) {
    const pattern = `%${escapeLike(query.q)}%`;
    conditions.push(
      or(ilike(words.term, pattern), ilike(words.translation, pattern)),
    );
  }

  const rows = await db
    .select({ word: words, category: categories })
    .from(words)
    .leftJoin(categories, eq(words.categoryId, categories.id))
    .where(and(...conditions))
    .orderBy(asc(words.term));

  return rows.map(({ word, category }) => toPublicWord(word, category));
}

/** "Registrar palabras": the word belongs to the student who registers it. */
export async function registerWord(
  user: UserRow,
  input: CreateWordInput,
): Promise<Word> {
  const db = getDb();
  const term = input.term.trim();

  if (input.categoryId) {
    const [category] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, input.categoryId));
    if (!category)
      throw new HttpError(400, "UNKNOWN_CATEGORY", "Category not found");
  }

  const [existing] = await db
    .select({ id: words.id })
    .from(words)
    .where(
      and(
        eq(words.userId, user.id),
        sql`lower(${words.term}) = lower(${term})`,
      ),
    );
  if (existing)
    throw new HttpError(409, "WORD_EXISTS", "You already have this word");

  const [created] = await db
    .insert(words)
    .values({
      userId: user.id,
      categoryId: input.categoryId ?? null,
      term,
      translation: input.translation?.trim() || null,
      phonetic: input.phonetic?.trim() || null,
    })
    .returning();
  if (!created) throw new HttpError(500, "INTERNAL", "Word could not be saved");

  const found = await findWordWithCategory(created.id);
  if (!found) throw new HttpError(500, "INTERNAL", "Word could not be loaded");
  return toPublicWord(found.word, found.category);
}

/**
 * Cache-first explanation: Neon first, Mistral only when `ai_explanation` is
 * still null, then persisted so the next request is a ~20 ms read.
 */
export async function explainWord(
  user: UserRow,
  wordId: string,
): Promise<Word> {
  const found = await findWordWithCategory(wordId);
  if (!found || !canSee(found.word, user.id)) {
    throw new HttpError(404, "NOT_FOUND", "Word not found");
  }
  if (found.word.aiExplanation) return toPublicWord(found.word, found.category);

  const explanation = await generateWordExplanation({
    userId: user.id,
    term: found.word.term,
    translation: found.word.translation,
    category: found.category?.name ?? null,
    level: toLevel(user.englishLevel),
  });

  await getDb()
    .update(words)
    .set({ aiExplanation: explanation })
    .where(eq(words.id, wordId));

  return toPublicWord(
    { ...found.word, aiExplanation: explanation },
    found.category,
  );
}
