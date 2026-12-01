import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { getTopic } from "../topics.api";

/**
 * One topic with its explanation. The first request generates and caches it on
 * the server; every later one is a fast read.
 */
export function useTopic(slug: string | undefined) {
  const { getToken, isSignedIn, userId } = useAuth();

  return useQuery({
    queryKey: ["topic", userId, slug],
    queryFn: async () => {
      if (!slug) throw new Error("missing slug");
      return getTopic(slug, await getToken());
    },
    enabled: !!isSignedIn && Boolean(slug),
    retry: false,
  });
}
