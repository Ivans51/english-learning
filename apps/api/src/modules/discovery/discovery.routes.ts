import { discoveryRequestSchema } from "@english-learning/shared";
import { Hono } from "hono";
import { jsonValidator } from "../../lib/validate";
import { type AuthEnv, withUser } from "../../middlewares/auth.middleware";
import { aiRateLimit } from "../../middlewares/rate-limit";
import { discoverCards } from "./discovery.service";

export const routes = new Hono<AuthEnv>();

/** POST /api/discovery/cards — five ephemeral cards for a type and topic. */
routes.post(
  "/discovery/cards",
  aiRateLimit(),
  jsonValidator(discoveryRequestSchema),
  withUser,
  async (c) => {
    const result = await discoverCards(c.var.user.id, c.req.valid("json"));
    return c.json(result);
  },
);
