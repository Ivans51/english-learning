import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { getProfile } from "../profile.api";

/** The signed-in user's profile — level, daily goal, streak. */
export function useProfile() {
  const { getToken, isSignedIn, userId } = useAuth();

  return useQuery({
    queryKey: ["profile", userId],
    queryFn: async () => getProfile(await getToken()),
    enabled: !!isSignedIn,
  });
}
