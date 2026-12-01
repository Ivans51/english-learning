import type { UpdateProfileInput, User } from "@english-learning/shared";
import { apiFetch } from "@/lib/api";

/** Signed-in user's profile (created on the server on first visit). */
export async function getProfile(token: string | null): Promise<User> {
  const res = await apiFetch("/api/profile", token);
  return (await res.json()) as User;
}

/** PATCH level, daily goal or display name. */
export async function updateProfile(
  patch: UpdateProfileInput,
  token: string | null,
): Promise<User> {
  const res = await apiFetch("/api/profile", token, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  return (await res.json()) as User;
}
