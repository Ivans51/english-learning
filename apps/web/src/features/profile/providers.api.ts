import type {
  AiProvider,
  CreateAiProviderInput,
  UpdateAiProviderInput,
} from "@english-learning/shared";
import { apiFetch, apiJson, apiJsonBody } from "@/lib/api";

/** The signed-in user's configured AI providers. */
export async function getProviders(
  token: string | null,
): Promise<AiProvider[]> {
  return apiJson<AiProvider[]>("/api/providers", token);
}

/** Add a provider (the first one becomes active on the server). */
export async function createProvider(
  input: CreateAiProviderInput,
  token: string | null,
): Promise<AiProvider> {
  return apiJsonBody<AiProvider>("/api/providers", token, "POST", input);
}

/** Update a provider's name, URL, key or model. */
export async function updateProvider(
  id: string,
  input: UpdateAiProviderInput,
  token: string | null,
): Promise<AiProvider> {
  return apiJsonBody<AiProvider>(`/api/providers/${id}`, token, "PATCH", input);
}

/** Make this the provider used for AI generation. */
export async function activateProvider(
  id: string,
  token: string | null,
): Promise<AiProvider> {
  return apiJson<AiProvider>(`/api/providers/${id}/activate`, token, {
    method: "POST",
  });
}

/** Remove a provider. */
export async function deleteProvider(
  id: string,
  token: string | null,
): Promise<void> {
  await apiFetch(`/api/providers/${id}`, token, { method: "DELETE" });
}
