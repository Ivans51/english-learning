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

/** Parse an HTTP(S) base URL before appending the completion path. */
export function parseAiProviderBaseUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      url.username ||
      url.password ||
      /[?#]/.test(url.href)
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

const baseUrlSchema = z
  .string()
  .trim()
  .min(1, "Base URL is required")
  .refine(
    (value) => parseAiProviderBaseUrl(value) !== null,
    "Enter an HTTP(S) base URL without credentials, query, or fragment",
  );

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

/** GET /api/providers */
export const aiProvidersResponseSchema = z.array(aiProviderSchema);

/** DELETE /api/providers/:id */
export const deleteAiProviderResponseSchema = z.object({
  ok: z.literal(true),
});

/** POST /api/providers/:id/test */
export const testAiProviderResponseSchema = z.object({
  ok: z.literal(true),
});

export type AiProvider = z.infer<typeof aiProviderSchema>;
export type AiProvidersResponse = z.infer<typeof aiProvidersResponseSchema>;
export type DeleteAiProviderResponse = z.infer<
  typeof deleteAiProviderResponseSchema
>;
export type TestAiProviderResponse = z.infer<
  typeof testAiProviderResponseSchema
>;
export type CreateAiProviderInput = z.infer<typeof createAiProviderSchema>;
export type UpdateAiProviderInput = z.infer<typeof updateAiProviderSchema>;
