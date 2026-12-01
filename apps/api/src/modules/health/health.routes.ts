import { Hono } from "hono";

/** Public liveness probe — no auth, no DB. */
export const routes = new Hono();

routes.get("/health", (c) => c.json({ ok: true }));
