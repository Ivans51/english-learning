import { z } from "zod";

/**
 * A user-configured AI provider (OpenAI-compatible endpoint). The API key is
 * stored server-side and never leaves the API, so the public shape only exposes
 * whether a key is set (`hasApiKey`) — never the key itself.
 */
export const aiProviderSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  baseUrl: z.string(),
  model: z.string(),
  isActive: z.boolean(),
  hasApiKey: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** A base URL like `https://api.openai.com/v1` (trailing slash optional). */
const baseUrlSchema = z
  .string()
  .trim()
  .min(1, "Base URL is required")
  .refine((value) => {
    try {
      new URL(value);
      return true;
    } catch {
      return false;
    }
  }, "Enter a valid URL, e.g. https://api.openai.com/v1");

/** POST /api/providers — add a new provider. */
export const createAiProviderSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(60),
  baseUrl: baseUrlSchema,
  apiKey: z.string().trim().min(1, "API key is required"),
  model: z.string().trim().min(1, "Model is required").max(120),
});

/** PATCH /api/providers/:id — at least one field; omit `apiKey` to keep it. */
export const updateAiProviderSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    baseUrl: baseUrlSchema.optional(),
    apiKey: z.string().trim().min(1).optional(),
    model: z.string().trim().min(1).max(120).optional(),
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    { message: "At least one field is required" },
  );

export type AiProvider = z.infer<typeof aiProviderSchema>;
export type CreateAiProviderInput = z.infer<typeof createAiProviderSchema>;
export type UpdateAiProviderInput = z.infer<typeof updateAiProviderSchema>;
