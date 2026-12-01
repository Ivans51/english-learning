import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";
import { getLessons } from "../lessons.api";

/** Fetches all lessons for the signed-in user. */
export function useLessons() {
  const { getToken, isSignedIn } = useAuth();

  return useQuery({
    queryKey: ["lessons"],
    queryFn: async () => getLessons(await getToken()),
    enabled: !!isSignedIn,
  });
}
