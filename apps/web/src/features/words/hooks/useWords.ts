import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";
import { getWords } from "../words.api";

export interface WordFilters {
  category?: string;
  q?: string;
}

/** Words the signed-in student can see, narrowed by category and search. */
export function useWords(filters: WordFilters = {}) {
  const { getToken, isSignedIn, userId } = useAuth();

  return useQuery({
    queryKey: ["words", userId, filters.category ?? "", filters.q ?? ""],
    queryFn: async () => getWords(filters, await getToken()),
    enabled: !!isSignedIn,
  });
}
