import { useAuth } from "@clerk/react";
import type { Word } from "@english-learning/shared";
import { useQuery } from "@tanstack/react-query";
import { getWords } from "../words.api";

export interface WordFilters {
  category?: string;
  q?: string;
  scope?: "all" | "official" | "mine";
  hideMastered?: boolean;
  page?: number;
  limit?: number;
}

export interface UseWordsResult {
  words: Word[];
  total: number;
  page: number;
  limit: number;
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
}

/** Words the signed-in student can see, narrowed by category, search and scope. */
export function useWords(filters: WordFilters = {}): UseWordsResult {
  const { getToken, isSignedIn, userId } = useAuth();

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: [
      "words",
      userId,
      filters.category ?? "",
      filters.q ?? "",
      filters.scope ?? "all",
      filters.hideMastered ?? false,
      filters.page ?? 1,
      filters.limit ?? 50,
    ],
    queryFn: async () => getWords(filters, await getToken()),
    enabled: !!isSignedIn,
  });

  return {
    words: data?.words ?? [],
    total: data?.total ?? 0,
    page: data?.page ?? 1,
    limit: data?.limit ?? 50,
    isLoading,
    isFetching,
    error: error as Error | null,
  };
}
