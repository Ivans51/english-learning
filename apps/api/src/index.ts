import { Hono } from "hono";
import { cors } from "hono/cors";
import { clerkMiddleware, getAuth } from "@hono/clerk-auth";
import { zValidator } from "@hono/zod-validator";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { lessons, progress, profiles } from "./db/schema";
import { submitAnswerSchema } from "@english-learning/shared";
import { isStorageConfigured, uploadMedia } from "./storage";

const app = new Hono();

const corsOrigin = process.env.CORS_ORIGIN ?? "http://localhost:5173";
app.use("*", cors({ origin: corsOrigin }));

// Clerk JWT verification. In dev without a Clerk secret the API still boots so the
// health endpoint keeps working; auth-protected routes then return 401.
if (process.env.CLERK_SECRET_KEY) {
  app.use("*", clerkMiddleware());
}

// ─── Auth guard (all API routes except health) ─────────────────────────────
app.use("/api/*", async (c, next) => {
  if (c.req.path === "/api/health") return next();
  if (!process.env.CLERK_SECRET_KEY) {
    return c.json({ error: "Clerk is not configured", code: "NO_CLERK" }, 503);
  }
  await next();
});

// ─── Health ────────────────────────────────────────────────────────────────
app.get("/api/health", (c) => c.json({ ok: true }));

// ─── Lessons ───────────────────────────────────────────────────────────────
app.get("/api/lessons", async (c) => {
  const auth = getAuth(c);
  if (!auth?.userId) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
  if (!process.env.DATABASE_URL) return c.json({ error: "DATABASE_URL not configured", code: "NO_DB" }, 503);
  const rows = await db.select().from(lessons);
  return c.json(rows);
});

app.get("/api/lessons/:id", async (c) => {
  const auth = getAuth(c);
  if (!auth?.userId) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
  if (!process.env.DATABASE_URL) return c.json({ error: "DATABASE_URL not configured", code: "NO_DB" }, 503);
  const id = c.req.param("id");
  const [row] = await db.select().from(lessons).where(eq(lessons.id, id));
  if (!row) return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
  return c.json(row);
});

// ─── Progress (submit answer) ──────────────────────────────────────────────
app.post("/api/progress", zValidator("json", submitAnswerSchema), async (c) => {
  const auth = getAuth(c);
  if (!auth?.userId) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
  if (!process.env.DATABASE_URL) return c.json({ error: "DATABASE_URL not configured", code: "NO_DB" }, 503);
  const { lessonId, answer } = c.req.valid("json");
  await db.insert(progress).values({ clerkUserId: auth.userId, lessonId, score: answer ? 100 : 0 });
  const [next] = await db.select().from(lessons).limit(1);
  return c.json({ ok: true, nextLesson: next ?? null });
});

// ─── Profile / streak ──────────────────────────────────────────────────────
app.get("/api/profile", async (c) => {
  const auth = getAuth(c);
  if (!auth?.userId) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
  if (!process.env.DATABASE_URL) return c.json({ error: "DATABASE_URL not configured", code: "NO_DB" }, 503);
  const [row] = await db.select().from(profiles).where(eq(profiles.clerkUserId, auth.userId));
  return c.json(row ?? { clerkUserId: auth.userId, streak: 0 });
});

// ─── Media (Neon Object Storage) ───────────────────────────────────────────
// POST /api/media  multipart/form-data: file (required), key (optional)
// Returns { key, url }. Only the returned url is persisted in Postgres (e.g. lessons.audio_url).
app.post("/api/media", async (c) => {
  const auth = getAuth(c);
  if (!auth?.userId) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
  if (!isStorageConfigured()) {
    return c.json({ error: "Neon Object Storage is not configured", code: "NO_STORAGE" }, 503);
  }

  const body = await c.req.parseBody();
  const file = body.file;
  if (!(file instanceof File)) {
    return c.json({ error: "A 'file' field is required", code: "NO_FILE" }, 400);
  }

  const requestedKey = typeof body.key === "string" && body.key.length > 0 ? body.key : undefined;
  const key = requestedKey ?? `audio/${crypto.randomUUID()}-${sanitize(file.name)}`;

  try {
    const { url } = await uploadMedia({ key, body: file, contentType: file.type || "application/octet-stream" });
    return c.json({ key, url });
  } catch (err) {
    console.error("media upload failed:", err);
    return c.json({ error: "Upload failed", code: "UPLOAD_FAILED" }, 500);
  }
});

function sanitize(name: string): string {
  return name.replace(/[^\w.\-]+/g, "_");
}

export default app;
export { app };