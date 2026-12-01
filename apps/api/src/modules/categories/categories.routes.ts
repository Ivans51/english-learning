import { asc, count, eq } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../../db";
import { categories, words } from "../../db/schema";

export const routes = new Hono();

/** Word filters, ordered by their curated sort_order. */
routes.get("/categories", async (c) => {
  const db = getDb();
  const rows = await db
    .select({
      id: categories.id,
      slug: categories.slug,
      name: categories.name,
      description: categories.description,
      icon: categories.icon,
      sortOrder: categories.sortOrder,
      wordCount: count(words.id),
    })
    .from(categories)
    .leftJoin(words, eq(words.categoryId, categories.id))
    .groupBy(categories.id)
    .orderBy(asc(categories.sortOrder), asc(categories.name));
  return c.json(
    rows.map((row) => ({ ...row, wordCount: Number(row.wordCount) })),
  );
});
