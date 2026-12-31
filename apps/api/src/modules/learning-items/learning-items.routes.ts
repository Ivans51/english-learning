import {
  saveLearningItemSchema,
  setLearningItemArchivedSchema,
  updateLearningItemSchema,
  vaultQuerySchema,
} from "@english-learning/shared";
import { Hono } from "hono";
import { jsonValidator, queryValidator } from "../../lib/validate";
import { type AuthEnv, withUser } from "../../middlewares/auth.middleware";
import {
  deleteLearningItem,
  getLearningItem,
  listVault,
  saveLearningItem,
  setLearningItemArchived,
  updateLearningItem,
} from "./learning-items.service";

export const routes = new Hono<AuthEnv>();

/** GET /api/learning-items — user-owned Vault with filters and pagination. */
routes.get(
  "/learning-items",
  queryValidator(vaultQuerySchema),
  withUser,
  async (c) => {
    return c.json(await listVault(c.var.user.id, c.req.valid("query")));
  },
);

/** GET /api/learning-items/:id — one item with all contexts. */
routes.get("/learning-items/:id", withUser, async (c) => {
  return c.json(await getLearningItem(c.var.user.id, c.req.param("id")));
});

/** POST /api/learning-items — save/upsert from analyzer, discovery or manual. */
routes.post(
  "/learning-items",
  jsonValidator(saveLearningItemSchema),
  withUser,
  async (c) => {
    const saved = await saveLearningItem(c.var.user.id, c.req.valid("json"));
    return c.json(saved, 201);
  },
);

/** PATCH /api/learning-items/:id — edit fields and type-specific metadata. */
routes.patch(
  "/learning-items/:id",
  jsonValidator(updateLearningItemSchema),
  withUser,
  async (c) => {
    const updated = await updateLearningItem(
      c.var.user.id,
      c.req.param("id"),
      c.req.valid("json"),
    );
    return c.json(updated);
  },
);

/** POST /api/learning-items/:id/archive — archive or restore an item. */
routes.post(
  "/learning-items/:id/archive",
  jsonValidator(setLearningItemArchivedSchema),
  withUser,
  async (c) => {
    const { archived } = c.req.valid("json");
    const updated = await setLearningItemArchived(
      c.var.user.id,
      c.req.param("id"),
      archived,
    );
    return c.json(updated);
  },
);

/** DELETE /api/learning-items/:id — permanently delete a user-owned item. */
routes.delete("/learning-items/:id", withUser, async (c) => {
  await deleteLearningItem(c.var.user.id, c.req.param("id"));
  return c.body(null, 204);
});
