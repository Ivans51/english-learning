import { asc } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../../db";
import { categories } from "../../db/schema";

export const routes = new Hono();

/** Word filters: Verbos Frasales, Viajes, Negocios… */
routes.get("/categories", async (c) => {
  const rows = await getDb()
    .select()
    .from(categories)
    .orderBy(asc(categories.name));
  return c.json(rows);
});
