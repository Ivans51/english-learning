import { getAuth } from "@hono/clerk-auth";
import { createMiddleware } from "hono/factory";
import { env } from "../config/env";
import {
  getOrCreateByClerkId,
  type UserRow,
} from "../modules/users/users.service";

/** Variables every API request handler can rely on. */
export type AuthEnv = {
  Variables: {
    clerkUserId: string;
    user: UserRow;
  };
};

/**
 * Session guard for `/api/*` (health is exempt).
 *
 * Answers the two failure modes the old code repeated in every handler:
 * no Clerk key at all → 503 `NO_CLERK`, no/invalid session → 401 `UNAUTHORIZED`.
 */
export const requireAuth = createMiddleware<AuthEnv>(async (c, next) => {
  if (c.req.path === "/api/health") return next();
  if (!env.CLERK_SECRET_KEY) {
    return c.json({ error: "Clerk is not configured", code: "NO_CLERK" }, 503);
  }
  const auth = getAuth(c);
  if (!auth?.userId) {
    return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
  }
  c.set("clerkUserId", auth.userId);
  await next();
});

/**
 * Loads the Neon user for the session (get-or-create on first visit) and puts
 * it on `c.var.user`. Requires `requireAuth` to have run first.
 */
export const withUser = createMiddleware<AuthEnv>(async (c, next) => {
  const clerkUserId = c.get("clerkUserId") ?? getAuth(c)?.userId;
  if (!clerkUserId) {
    return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
  }
  c.set("user", await getOrCreateByClerkId(clerkUserId));
  await next();
});
