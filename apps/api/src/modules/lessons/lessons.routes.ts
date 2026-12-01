import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db";
import { lessons } from "../../db/schema";
import type { AuthEnv } from "../../middlewares/auth.middleware";

export const routes = new Hono<AuthEnv>();

const lessonIdSchema = z.string().uuid();

routes.get("/lessons", async (c) => {
  const rows = await getDb().select().from(lessons);
  return c.json(rows);
});

routes.get("/lessons/:id", async (c) => {
  const id = c.req.param("id");
  if (!lessonIdSchema.safeParse(id).success) {
    return c.json({ error: "Invalid lesson id", code: "INVALID_ID" }, 400);
  }
  const [row] = await getDb().select().from(lessons).where(eq(lessons.id, id));
  if (!row) return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
  return c.json(row);
});
