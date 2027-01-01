import {
  type AiProvider,
  aiProviderSchema,
  aiProvidersResponseSchema,
  type CreateAiProviderInput,
  deleteAiProviderResponseSchema,
  type TestAiProviderResponse,
  testAiProviderResponseSchema,
  type UpdateAiProviderInput,
} from "@english-learning/shared";
import { apiJson, apiJsonBody } from "@/lib/api";

/** The signed-in user's configured AI providers. */
export async function getProviders(
  token: string | null,
): Promise<AiProvider[]> {
  return apiJson("/api/providers", token, aiProvidersResponseSchema);
}

/** Add a provider (the first one becomes active on the server). */
export async function createProvider(
  input: CreateAiProviderInput,
  token: string | null,
): Promise<AiProvider> {
  return apiJsonBody("/api/providers", token, "POST", input, aiProviderSchema);
}

/** Update a provider's name, URL, key or model. */
export async function updateProvider(
  id: string,
  input: UpdateAiProviderInput,
  token: string | null,
): Promise<AiProvider> {
  return apiJsonBody(
    `/api/providers/${id}`,
    token,
    "PATCH",
    input,
    aiProviderSchema,
  );
}

/** Make this the provider used for AI generation. */
export async function activateProvider(
  id: string,
  token: string | null,
): Promise<AiProvider> {
  return apiJson(`/api/providers/${id}/activate`, token, aiProviderSchema, {
    method: "POST",
  });
}

/** Send a tiny test request through a saved provider. */
export async function testProvider(
  id: string,
  token: string | null,
): Promise<TestAiProviderResponse> {
  return apiJson(
    `/api/providers/${id}/test`,
    token,
    testAiProviderResponseSchema,
    {
      method: "POST",
    },
  );
}

/** Remove a provider. */
export async function deleteProvider(
  id: string,
  token: string | null,
): Promise<void> {
  await apiJson(`/api/providers/${id}`, token, deleteAiProviderResponseSchema, {
    method: "DELETE",
  });
}
