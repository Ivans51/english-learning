import { clerkMiddleware } from "@hono/clerk-auth";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { env } from "./config/env";
import { HttpError } from "./lib/errors";
import { captureException, initSentry } from "./lib/sentry";
import { requireAuth } from "./middlewares/auth.middleware";
import { rateLimit } from "./middlewares/rate-limit";
import { routes as categoryRoutes } from "./modules/categories/categories.routes";
import { routes as chatRoutes } from "./modules/chat/chat.routes";
import { routes as healthRoutes } from "./modules/health/health.routes";
import { routes as mediaRoutes } from "./modules/media/media.routes";
import { routes as practiceRoutes } from "./modules/practice/practice.routes";
import { routes as providerRoutes } from "./modules/providers/providers.routes";
import { routes as studyRoutes } from "./modules/study/study.routes";
import { routes as topicRoutes } from "./modules/topics/topics.routes";
import { routes as translateRoutes } from "./modules/translate/translate.routes";
import { routes as userRoutes } from "./modules/users/users.routes";
import { routes as wordRoutes } from "./modules/words/words.routes";

/**
 * Composition only: cross-cutting middleware, the error contract, and the
 * route mounts. Domain logic lives in `modules/`, external services in `lib/`
 * and `db/`.
 */
initSentry();

const app = new Hono();

// ─── 1. Cross-cutting middleware ─────────────────────────────────────────────
app.use("*", cors({ origin: env.CORS_ORIGIN }));
app.use("*", secureHeaders());

// Above the 10 MB media cap, so an oversized upload is rejected before parsing.
app.use(
  "/api/*",
  bodyLimit({
    maxSize: 12 * 1024 * 1024,
    onError: (c) =>
      c.json({ error: "Request body too large", code: "BODY_TOO_LARGE" }, 413),
  }),
);
app.use(
  "/api/*",
  rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX,
  }),
);

// Clerk JWT verification. Without a secret the API still boots so /api/health
// keeps working; protected routes then answer 503 NO_CLERK.
if (env.CLERK_SECRET_KEY) {
  app.use("*", clerkMiddleware());
}

// 503/401 handling for every API route (health exempt).
app.use("/api/*", requireAuth);

// ─── 2. Error contract: { error, code } everywhere ───────────────────────────
app.onError((err, c) => {
  if (err instanceof HttpError) {
    if (err.status >= 500) captureException(err, { path: c.req.path });
    return c.json(
      { error: err.message, code: err.code },
      err.status as ContentfulStatusCode,
    );
  }
  captureException(err, { path: c.req.path });
  console.error("unhandled error:", err);
  return c.json(
    { error: "Internal server error", code: "INTERNAL_ERROR" },
    500,
  );
});

// ─── 3. Routes (each module sees paths relative to /api) ─────────────────────
app.route("/api", healthRoutes);
app.route("/api", mediaRoutes);
app.route("/api", userRoutes);
app.route("/api", categoryRoutes);
app.route("/api", chatRoutes);
app.route("/api", wordRoutes);
app.route("/api", topicRoutes);
app.route("/api", practiceRoutes);
app.route("/api", providerRoutes);
app.route("/api", translateRoutes);
app.route("/api", studyRoutes);

export default app;
export { app };
