import {
  type UpdateProfileInput,
  type User,
  userSchema,
} from "@english-learning/shared";
import { apiJson, apiJsonBody } from "@/lib/api";

/** Signed-in user's profile (created on the server on first visit). */
export async function getProfile(token: string | null): Promise<User> {
  return apiJson("/api/profile", token, userSchema);
}

/** PATCH level, daily goal or display name. */
export async function updateProfile(
  patch: UpdateProfileInput,
  token: string | null,
): Promise<User> {
  return apiJsonBody("/api/profile", token, "PATCH", patch, userSchema);
}
