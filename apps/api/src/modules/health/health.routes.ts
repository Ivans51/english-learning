import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { env } from "../../config/env";
import { getDb } from "../../db";

/** Public liveness/readiness probe — no auth. Touches Neon when configured. */
export const routes = new Hono();

routes.get("/health", async (c) => {
  if (!env.DATABASE_URL) {
    return c.json({ status: "ok", db: "not_configured" });
  }
  try {
    const db = getDb();
    await db.execute(sql`select 1`);
    return c.json({ status: "ok", db: "connected" });
  } catch {
    return c.json({ status: "error", db: "disconnected" }, 503);
  }
});
