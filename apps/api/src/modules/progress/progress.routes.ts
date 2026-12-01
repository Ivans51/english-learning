import { submitAnswerSchema } from "@english-learning/shared";
import { Hono } from "hono";
import { getDb } from "../../db";
import { lessons, progress } from "../../db/schema";
import { jsonValidator } from "../../lib/validate";
import type { AuthEnv } from "../../middlewares/auth.middleware";

export const routes = new Hono<AuthEnv>();

/** Records an answer and returns the next lesson to study. */
routes.post("/progress", jsonValidator(submitAnswerSchema), async (c) => {
  const { lessonId, answer } = c.req.valid("json");
  const db = getDb();

  await db.insert(progress).values({
    clerkUserId: c.var.clerkUserId,
    lessonId,
    score: answer ? 100 : 0,
  });

  const [next] = await db.select().from(lessons).limit(1);
  return c.json({ ok: true, nextLesson: next ?? null });
});
