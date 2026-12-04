import { useAuth } from "@clerk/react";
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

/** Words the signed-in student can see, narrowed by category, search and scope. */
export function useWords(filters: WordFilters = {}) {
  const { getToken, isSignedIn, userId } = useAuth();

  return useQuery({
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
}
