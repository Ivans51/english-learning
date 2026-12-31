import { useAuth } from "@clerk/react";
import type {
  LearningItem,
  SaveLearningItemInput,
  UpdateLearningItemInput,
} from "@english-learning/shared";
import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { ApiError } from "@/lib/api";
import {
  deleteLearningItem,
  getVault,
  saveLearningItem,
  setLearningItemArchived,
  updateLearningItem,
  type VaultFilters,
} from "../vault.api";

export const vaultQueryKey = (userId: string | null | undefined) =>
  ["vault", userId] as const;

export const studyQueueQueryKey = (userId: string | null | undefined) =>
  ["study", "queue", userId] as const;

export function invalidateLearningData(
  queryClient: QueryClient,
  userId: string | null | undefined,
) {
  queryClient.invalidateQueries({ queryKey: vaultQueryKey(userId) });
  queryClient.invalidateQueries({ queryKey: studyQueueQueryKey(userId) });
}

function invalidateVaultOnNotFound(
  queryClient: QueryClient,
  userId: string | null | undefined,
  error: unknown,
) {
  if ((error as ApiError | undefined)?.status === 404) {
    queryClient.invalidateQueries({ queryKey: vaultQueryKey(userId) });
  }
}

export function useVault(filters: VaultFilters = {}) {
  const { getToken, isSignedIn, userId } = useAuth();
  const normalized = {
    q: filters.q ?? "",
    type: filters.type ?? "",
    mastery: filters.mastery ?? "",
    status: filters.status ?? "active",
    page: filters.page ?? 1,
    limit: filters.limit ?? 20,
  };

  const query = useQuery({
    queryKey: [
      ...vaultQueryKey(userId),
      normalized.q,
      normalized.type,
      normalized.mastery,
      normalized.status,
      normalized.page,
      normalized.limit,
    ],
    queryFn: async () =>
      getVault(
        {
          q: normalized.q || undefined,
          type: normalized.type
            ? (normalized.type as NonNullable<VaultFilters["type"]>)
            : undefined,
          mastery: normalized.mastery
            ? (normalized.mastery as NonNullable<VaultFilters["mastery"]>)
            : undefined,
          status: normalized.status as NonNullable<VaultFilters["status"]>,
          page: normalized.page,
          limit: normalized.limit,
        },
        await getToken(),
      ),
    enabled: !!isSignedIn,
  });

  return {
    items: query.data?.items ?? ([] as LearningItem[]),
    total: query.data?.total ?? 0,
    page: query.data?.page ?? normalized.page,
    limit: query.data?.limit ?? normalized.limit,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error as Error | null,
  };
}

export function useSaveLearningItem() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: SaveLearningItemInput) =>
      saveLearningItem(input, await getToken()),
    onSuccess: () => invalidateLearningData(queryClient, userId),
  });
}

export function useUpdateLearningItem() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      itemId,
      input,
    }: {
      itemId: string;
      input: UpdateLearningItemInput;
    }) => updateLearningItem(itemId, input, await getToken()),
    onSuccess: () => invalidateLearningData(queryClient, userId),
    onError: (error) => invalidateVaultOnNotFound(queryClient, userId, error),
  });
}

export function useArchiveLearningItem() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      itemId,
      archived,
    }: {
      itemId: string;
      archived: boolean;
    }) => setLearningItemArchived(itemId, archived, await getToken()),
    onSuccess: () => invalidateLearningData(queryClient, userId),
    onError: (error) => invalidateVaultOnNotFound(queryClient, userId, error),
  });
}

export function useDeleteLearningItem() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (itemId: string) =>
      deleteLearningItem(itemId, await getToken()),
    onSuccess: () => invalidateLearningData(queryClient, userId),
    onError: (error) => invalidateVaultOnNotFound(queryClient, userId, error),
  });
}
