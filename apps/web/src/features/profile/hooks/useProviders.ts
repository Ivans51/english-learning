import { useAuth } from "@clerk/react";
import type {
  CreateAiProviderInput,
  UpdateAiProviderInput,
} from "@english-learning/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  activateProvider,
  createProvider,
  deleteProvider,
  getProviders,
  testProvider,
  updateProvider,
} from "../providers.api";

const PROVIDERS_KEY = ["providers"] as const;

/** The signed-in user's AI providers (name, URL, model — never the key). */
export function useProviders() {
  const { getToken, isSignedIn, userId } = useAuth();

  return useQuery({
    queryKey: [...PROVIDERS_KEY, userId],
    queryFn: async () => getProviders(await getToken()),
    enabled: !!isSignedIn,
  });
}

/**
 * True once the provider list has loaded and none of the user's providers is
 * active. AI features have no built-in fallback, so this drives the CTA state.
 */
export function useNoActiveProvider() {
  const query = useProviders();
  const providers = query.data;
  return {
    isLoading: query.isLoading,
    noActiveProvider:
      providers !== undefined &&
      !providers.some((provider) => provider.isActive),
  };
}

/** Shared invalidation so every mutation refreshes the list. */
function useInvalidateProviders() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: PROVIDERS_KEY });
}

export function useCreateProvider() {
  const { getToken } = useAuth();
  const invalidate = useInvalidateProviders();
  return useMutation({
    mutationFn: async (input: CreateAiProviderInput) =>
      createProvider(input, await getToken()),
    onSuccess: invalidate,
  });
}

export function useUpdateProvider() {
  const { getToken } = useAuth();
  const invalidate = useInvalidateProviders();
  return useMutation({
    mutationFn: async ({
      id,
      input,
    }: {
      id: string;
      input: UpdateAiProviderInput;
    }) => updateProvider(id, input, await getToken()),
    onSuccess: invalidate,
  });
}

export function useActivateProvider() {
  const { getToken } = useAuth();
  const invalidate = useInvalidateProviders();
  return useMutation({
    mutationFn: async (id: string) => activateProvider(id, await getToken()),
    onSuccess: invalidate,
  });
}

export function useTestProvider() {
  const { getToken } = useAuth();
  return useMutation({
    mutationFn: async (id: string) => testProvider(id, await getToken()),
  });
}

export function useDeleteProvider() {
  const { getToken } = useAuth();
  const invalidate = useInvalidateProviders();
  return useMutation({
    mutationFn: async (id: string) => deleteProvider(id, await getToken()),
    onSuccess: invalidate,
  });
}
