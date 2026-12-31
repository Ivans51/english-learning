import { analyzerRequestSchema } from "@english-learning/shared";
import { Hono } from "hono";
import { jsonValidator } from "../../lib/validate";
import { type AuthEnv, withUser } from "../../middlewares/auth.middleware";
import { aiRateLimit } from "../../middlewares/rate-limit";
import { analyzeText } from "./analyzer.service";

export const routes = new Hono<AuthEnv>();

/** POST /api/translate — analyze text and return translations + expressions. */
routes.post(
  "/translate",
  aiRateLimit(),
  jsonValidator(analyzerRequestSchema),
  withUser,
  async (c) => {
    const result = await analyzeText(c.var.user.id, c.req.valid("json"));
    return c.json(result);
  },
);
