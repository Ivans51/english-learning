import type { UpdateProfileInput, User } from "@english-learning/shared";
import { eq } from "drizzle-orm";
import { getDb } from "../../db";
import { users } from "../../db/schema";
import { HttpError } from "../../lib/errors";
import { toLevel } from "../../lib/level";

export type UserRow = typeof users.$inferSelect;

/**
 * Get-or-create: Clerk tells us *who* signed in, this row stores what Clerk
 * doesn't know (level, native language, daily goal). Safe under concurrency —
 * a lost insert race falls through to the select.
 */
export async function getOrCreateByClerkId(clerkId: string): Promise<UserRow> {
  const db = getDb();
  const [created] = await db
    .insert(users)
    .values({ clerkId })
    .onConflictDoNothing({ target: users.clerkId })
    .returning();
  if (created) return created;

  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.clerkId, clerkId));
  if (!existing)
    throw new HttpError(500, "INTERNAL", "User could not be loaded");
  return existing;
}

export async function updateProfile(
  clerkId: string,
  patch: UpdateProfileInput,
): Promise<UserRow> {
  const db = getDb();
  const [updated] = await db
    .update(users)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(users.clerkId, clerkId))
    .returning();
  if (!updated) throw new HttpError(404, "NOT_FOUND", "User not found");
  return updated;
}

/** Wire shape: keeps `clerkUserId` for the original `/api/profile` contract. */
export function toPublicUser(row: UserRow): User {
  return {
    id: row.id,
    clerkUserId: row.clerkId,
    displayName: row.displayName,
    englishLevel: toLevel(row.englishLevel),
    nativeLanguage: row.nativeLanguage,
    dailyReviewLimit: row.dailyReviewLimit,
    streak: row.streak,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
