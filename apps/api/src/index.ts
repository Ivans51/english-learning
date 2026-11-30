import { Hono } from "hono";
import { cors } from "hono/cors";
import { clerkMiddleware, getAuth } from "@hono/clerk-auth";
import { zValidator } from "@hono/zod-validator";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { lessons, progress, profiles } from "./db/schema";
import { submitAnswerSchema } from "@english-learning/shared";

const app = new Hono();

app.use("*", cors({ origin: process.env.CORS_ORIGIN ?? "http://localhost:5173" }));
app.use("*", clerkMiddleware());

app.get("/api/health", (c) => c.json({ ok: true }));

app.get("/api/lessons", async (c) => {
  const auth = getAuth(c);
  if (!auth?.userId) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
  const rows = await db.select().from(lessons);
  return c.json(rows);
});

app.get("/api/lessons/:id", async (c) => {
  const auth = getAuth(c);
  if (!auth?.userId) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
  const id = c.req.param("id");
  const [row] = await db.select().from(lessons).where(eq(lessons.id, id));
  if (!row) return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
  return c.json(row);
});

app.post("/api/progress", zValidator("json", submitAnswerSchema), async (c) => {
  const auth = getAuth(c);
  if (!auth?.userId) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
  const { lessonId, answer } = c.req.valid("json");
  await db.insert(progress).values({ clerkUserId: auth.userId, lessonId, score: answer ? 100 : 0 });
  const [next] = await db.select().from(lessons).limit(1);
  return c.json({ ok: true, nextLesson: next ?? null });
});

app.get("/api/profile", async (c) => {
  const auth = getAuth(c);
  if (!auth?.userId) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
  const [row] = await db.select().from(profiles).where(eq(profiles.clerkUserId, auth.userId));
  return c.json(row ?? { clerkUserId: auth.userId, streak: 0 });
});

export default app;
export { app };
