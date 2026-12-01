import { Hono } from "hono";
import { isStorageConfigured, uploadMedia } from "../../lib/storage";
import type { AuthEnv } from "../../middlewares/auth.middleware";

export const routes = new Hono<AuthEnv>();

/** Audio formats only — anything else is rejected before it reaches storage. */
const ALLOWED_MEDIA_TYPES = new Set([
  "audio/mpeg",
  "audio/wav",
  "audio/ogg",
  "audio/webm",
  "audio/mp4",
]);
const MAX_MEDIA_BYTES = 10 * 1024 * 1024;

/**
 * POST /api/media — multipart/form-data: file (required), key (optional).
 * Returns `{ key, url }`; only the url is persisted in Postgres.
 */
routes.post("/media", async (c) => {
  if (!isStorageConfigured()) {
    return c.json(
      { error: "Neon Object Storage is not configured", code: "NO_STORAGE" },
      503,
    );
  }

  const body = await c.req.parseBody();
  const file = body.file;
  if (!(file instanceof File)) {
    return c.json(
      { error: "A 'file' field is required", code: "NO_FILE" },
      400,
    );
  }

  if (file.size > MAX_MEDIA_BYTES) {
    return c.json(
      { error: "File too large (max 10 MB)", code: "FILE_TOO_LARGE" },
      413,
    );
  }
  const contentType = file.type || "application/octet-stream";
  if (!ALLOWED_MEDIA_TYPES.has(contentType)) {
    return c.json(
      { error: "Unsupported media type", code: "UNSUPPORTED_MEDIA_TYPE" },
      415,
    );
  }

  const requestedKey =
    typeof body.key === "string" && body.key.length > 0
      ? body.key.replace(/[^a-zA-Z0-9._\-/]/g, "_").slice(0, 200)
      : undefined;
  const key =
    requestedKey ?? `audio/${crypto.randomUUID()}-${sanitize(file.name)}`;

  try {
    const { url } = await uploadMedia({ key, body: file, contentType });
    return c.json({ key, url });
  } catch (err) {
    console.error("media upload failed:", err);
    return c.json({ error: "Upload failed", code: "UPLOAD_FAILED" }, 500);
  }
});

function sanitize(name: string): string {
  return name.replace(/[^\w.-]+/g, "_").slice(0, 120);
}
