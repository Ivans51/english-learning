import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { getLessons } from "../lessons.api";

/** Fetches all lessons for the signed-in user. */
export function useLessons() {
  const { getToken, isSignedIn, userId } = useAuth();

  return useQuery({
    queryKey: ["lessons", userId],
    queryFn: async () => getLessons(await getToken()),
    enabled: !!isSignedIn,
  });
}
