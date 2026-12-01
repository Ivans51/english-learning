import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";
import { getTopics } from "../topics.api";

/** Grammar topics (Has vs Have…), titles only. */
export function useTopics() {
  const { getToken, isSignedIn, userId } = useAuth();

  return useQuery({
    queryKey: ["topics", userId],
    queryFn: async () => getTopics(await getToken()),
    enabled: !!isSignedIn,
  });
}
