import type {
  AiProvider,
  CreateAiProviderInput,
  UpdateAiProviderInput,
} from "@english-learning/shared";
import { apiFetch } from "@/lib/api";

/** The signed-in user's configured AI providers. */
export async function getProviders(
  token: string | null,
): Promise<AiProvider[]> {
  const res = await apiFetch("/api/providers", token);
  return (await res.json()) as AiProvider[];
}

/** Add a provider (the first one becomes active on the server). */
export async function createProvider(
  input: CreateAiProviderInput,
  token: string | null,
): Promise<AiProvider> {
  const res = await apiFetch("/api/providers", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return (await res.json()) as AiProvider;
}

/** Update a provider's name, URL, key or model. */
export async function updateProvider(
  id: string,
  input: UpdateAiProviderInput,
  token: string | null,
): Promise<AiProvider> {
  const res = await apiFetch(`/api/providers/${id}`, token, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return (await res.json()) as AiProvider;
}

/** Make this the provider used for AI generation. */
export async function activateProvider(
  id: string,
  token: string | null,
): Promise<AiProvider> {
  const res = await apiFetch(`/api/providers/${id}/activate`, token, {
    method: "POST",
  });
  return (await res.json()) as AiProvider;
}

/** Remove a provider. */
export async function deleteProvider(
  id: string,
  token: string | null,
): Promise<void> {
  await apiFetch(`/api/providers/${id}`, token, { method: "DELETE" });
}
