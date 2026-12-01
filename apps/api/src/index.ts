import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { bodyLimit } from "hono/body-limit";
import { clerkMiddleware, getAuth } from "@hono/clerk-auth";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { lessons, progress, profiles } from "./db/schema";
import { submitAnswerSchema } from "@english-learning/shared";
import { isStorageConfigured, uploadMedia } from "./storage";
import { rateLimit } from "./rate-limit";

const app = new Hono();

const corsOrigin = process.env.CORS_ORIGIN ?? "http://localhost:5173";
app.use("*", cors({ origin: corsOrigin }));
app.use("*", secureHeaders());
app.use(
  "/api/*",
  bodyLimit({
    maxSize: 12 * 1024 * 1024, // 12 MB, above the 10 MB media cap
    onError: (c) => c.json({ error: "Request body too large", code: "BODY_TOO_LARGE" }, 413),
  })
);
app.use("/api/*", rateLimit());

// Clerk JWT verification. In dev without a Clerk secret the API still boots so the
// health endpoint keeps working; auth-protected routes then return 401.
if (process.env.CLERK_SECRET_KEY) {
  app.use("*", clerkMiddleware());
}

// ─── Centralized auth guard (all API routes except health) ──────────────────
app.use("/api/*", async (c, next) => {
  if (c.req.path === "/api/health") return next();
  if (!process.env.CLERK_SECRET_KEY) {
    return c.json({ error: "Clerk is not configured", code: "NO_CLERK" }, 503);
  }
  const auth = getAuth(c);
  if (!auth?.userId) {
    return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
  }
  await next();
});

// ─── Global error handler ───────────────────────────────────────────────────
app.onError((err, c) => {
  console.error("unhandled error:", err);
  return c.json({ error: "Internal server error", code: "INTERNAL_ERROR" }, 500);
});

// ─── Health ────────────────────────────────────────────────────────────────
app.get("/api/health", (c) => c.json({ ok: true }));

// ─── Lessons ───────────────────────────────────────────────────────────────
app.get("/api/lessons", async (c) => {
  if (!process.env.DATABASE_URL) return c.json({ error: "DATABASE_URL not configured", code: "NO_DB" }, 503);
  const rows = await db.select().from(lessons);
  return c.json(rows);
});

const lessonIdParam = z.string().uuid();

app.get("/api/lessons/:id", async (c) => {
  if (!process.env.DATABASE_URL) return c.json({ error: "DATABASE_URL not configured", code: "NO_DB" }, 503);
  const parsed = lessonIdParam.safeParse(c.req.param("id"));
  if (!parsed.success) {
    return c.json({ error: "Invalid lesson id", code: "INVALID_ID" }, 400);
  }
  const [row] = await db.select().from(lessons).where(eq(lessons.id, parsed.data));
  if (!row) return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
  return c.json(row);
});

// ─── Progress (submit answer) ──────────────────────────────────────────────
app.post(
  "/api/progress",
  zValidator("json", submitAnswerSchema, (result, c) => {
    if (!result.success) {
      return c.json({ error: "Invalid request", code: "VALIDATION_ERROR" }, 400);
    }
  }),
  async (c) => {
    if (!process.env.DATABASE_URL) return c.json({ error: "DATABASE_URL not configured", code: "NO_DB" }, 503);
    const auth = getAuth(c);
    const { lessonId, answer } = c.req.valid("json");
    await db.insert(progress).values({ clerkUserId: auth!.userId!, lessonId, score: answer ? 100 : 0 });
    const [next] = await db.select().from(lessons).limit(1);
    return c.json({ ok: true, nextLesson: next ?? null });
  }
);

// ─── Profile / streak ──────────────────────────────────────────────────────
app.get("/api/profile", async (c) => {
  if (!process.env.DATABASE_URL) return c.json({ error: "DATABASE_URL not configured", code: "NO_DB" }, 503);
  const auth = getAuth(c);
  const userId = auth!.userId!;
  const [row] = await db.select().from(profiles).where(eq(profiles.clerkUserId, userId));
  return c.json(row ?? { clerkUserId: userId, streak: 0 });
});

// ─── Media (Neon Object Storage) ───────────────────────────────────────────
// POST /api/media  multipart/form-data: file (required), key (optional)
// Returns { key, url }. Only the returned url is persisted in Postgres (e.g. lessons.audio_url).
const ALLOWED_MEDIA_TYPES = new Set(["audio/mpeg", "audio/wav", "audio/ogg", "audio/webm", "audio/mp4"]);
const MAX_MEDIA_BYTES = 10 * 1024 * 1024;

app.post("/api/media", async (c) => {
  if (!isStorageConfigured()) {
    return c.json({ error: "Neon Object Storage is not configured", code: "NO_STORAGE" }, 503);
  }

  const body = await c.req.parseBody();
  const file = body.file;
  if (!(file instanceof File)) {
    return c.json({ error: "A 'file' field is required", code: "NO_FILE" }, 400);
  }

  if (file.size > MAX_MEDIA_BYTES) {
    return c.json({ error: "File too large (max 10 MB)", code: "FILE_TOO_LARGE" }, 413);
  }
  const contentType = file.type || "application/octet-stream";
  if (!ALLOWED_MEDIA_TYPES.has(contentType)) {
    return c.json({ error: "Unsupported media type", code: "UNSUPPORTED_MEDIA_TYPE" }, 415);
  }

  const requestedKey =
    typeof body.key === "string" && body.key.length > 0
      ? body.key.replace(/[^a-zA-Z0-9._\-/]/g, "_").slice(0, 200)
      : undefined;
  const key = requestedKey ?? `audio/${crypto.randomUUID()}-${sanitize(file.name)}`;

  try {
    const { url } = await uploadMedia({ key, body: file, contentType });
    return c.json({ key, url });
  } catch (err) {
    console.error("media upload failed:", err);
    return c.json({ error: "Upload failed", code: "UPLOAD_FAILED" }, 500);
  }
});

function sanitize(name: string): string {
  return name.replace(/[^\w.\-]+/g, "_").slice(0, 120);
}

export default app;
export { app };