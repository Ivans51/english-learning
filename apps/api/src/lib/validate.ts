import { zValidator } from "@hono/zod-validator";
import type { z } from "zod";

/**
 * Body/query validators that keep the house error shape `{ error, code }`.
 *
 * Without the hook, `zValidator` responds with Zod's own payload — leaking the
 * schema and being the one endpoint in the API that breaks the contract the
 * web client parses. The generic message is deliberate (no schema leak).
 */
export function jsonValidator<T extends z.ZodType>(schema: T) {
  return zValidator("json", schema, (result, c) => {
    if (result.success) return;
    return c.json({ error: "Invalid request", code: "VALIDATION_ERROR" }, 400);
  });
}

/** Same contract for query strings (`GET /api/learning-items?q=…&type=…`). */
export function queryValidator<T extends z.ZodType>(schema: T) {
  return zValidator("query", schema, (result, c) => {
    if (result.success) return;
    return c.json({ error: "Invalid request", code: "VALIDATION_ERROR" }, 400);
  });
}
