import {
  createAiProviderSchema,
  updateAiProviderSchema,
} from "@english-learning/shared";
import { Hono } from "hono";
import { z } from "zod";
import { jsonValidator } from "../../lib/validate";
import { type AuthEnv, withUser } from "../../middlewares/auth.middleware";
import {
  activateProvider,
  createProvider,
  deleteProvider,
  listProviders,
  testProvider,
  updateProvider,
} from "./providers.service";

export const routes = new Hono<AuthEnv>();

const providerIdSchema = z.string().uuid();

/** GET /api/providers — the signed-in user's configured providers. */
routes.get("/providers", withUser, async (c) => {
  return c.json(await listProviders(c.var.user.id));
});

/** POST /api/providers — add a provider (first one becomes active). */
routes.post(
  "/providers",
  jsonValidator(createAiProviderSchema),
  withUser,
  async (c) => {
    const created = await createProvider(c.var.user.id, c.req.valid("json"));
    return c.json(created, 201);
  },
);

/** PATCH /api/providers/:id — update name, URL, key or model. */
routes.patch(
  "/providers/:id",
  jsonValidator(updateAiProviderSchema),
  withUser,
  async (c) => {
    const id = c.req.param("id");
    if (!providerIdSchema.safeParse(id).success) {
      return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
    }
    const updated = await updateProvider(
      c.var.user.id,
      id,
      c.req.valid("json"),
    );
    return c.json(updated);
  },
);

/** POST /api/providers/:id/activate — make this the provider used for AI. */
routes.post("/providers/:id/activate", withUser, async (c) => {
  const id = c.req.param("id");
  if (!providerIdSchema.safeParse(id).success) {
    return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
  }
  return c.json(await activateProvider(c.var.user.id, id));
});

/** POST /api/providers/:id/test — verify the saved endpoint answers. */
routes.post("/providers/:id/test", withUser, async (c) => {
  const id = c.req.param("id");
  if (!providerIdSchema.safeParse(id).success) {
    return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
  }
  await testProvider(c.var.user.id, id);
  return c.json({ ok: true });
});

/** DELETE /api/providers/:id */
routes.delete("/providers/:id", withUser, async (c) => {
  const id = c.req.param("id");
  if (!providerIdSchema.safeParse(id).success) {
    return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
  }
  await deleteProvider(c.var.user.id, id);
  return c.json({ ok: true });
});
