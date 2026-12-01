import { z } from "zod";
import { levelSchema } from "./lesson";

/** Profile row as the API returns it (Clerk owns the identity, Neon the preferences). */
export const userSchema = z.object({
  id: z.string().uuid(),
  /** Kept for compatibility with the original `/api/profile` response. */
  clerkUserId: z.string().min(1).max(256),
  displayName: z.string().max(120),
  englishLevel: levelSchema,
  nativeLanguage: z.string().min(2).max(35),
  dailyGoalWords: z.number().int().positive(),
  streak: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** PATCH /api/profile — at least one field. */
export const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(120).optional(),
    englishLevel: levelSchema.optional(),
    dailyGoalWords: z.number().int().min(1).max(200).optional(),
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    {
      message: "At least one field is required",
    },
  );

export type User = z.infer<typeof userSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
