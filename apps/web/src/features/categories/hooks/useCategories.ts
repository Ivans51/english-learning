import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";
import { getCategories } from "../categories.api";

/** Word filters (Verbos frasales, Viajes…). */
export function useCategories() {
  const { getToken, isSignedIn, userId } = useAuth();

  return useQuery({
    queryKey: ["categories", userId],
    queryFn: async () => getCategories(await getToken()),
    enabled: !!isSignedIn,
    staleTime: 5 * 60 * 1000,
  });
}
