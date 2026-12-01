import { updateProfileSchema } from "@english-learning/shared";
import { Hono } from "hono";
import { jsonValidator } from "../../lib/validate";
import { withUser } from "../../middlewares/auth.middleware";
import { toPublicUser, updateProfile } from "./users.service";

export const routes = new Hono();

/** Signed-in user's profile; the row is created on first visit. */
routes.get("/profile", withUser, (c) => c.json(toPublicUser(c.var.user)));

/** Update level, daily goal or display name. */
routes.patch(
  "/profile",
  jsonValidator(updateProfileSchema),
  withUser,
  async (c) => {
    const updated = await updateProfile(c.var.clerkUserId, c.req.valid("json"));
    return c.json(toPublicUser(updated));
  },
);
