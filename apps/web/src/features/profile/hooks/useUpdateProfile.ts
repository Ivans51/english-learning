import { useAuth } from "@clerk/react";
import type { UpdateProfileInput } from "@english-learning/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateProfile } from "../profile.api";

/** Updates the profile and refreshes it everywhere it is shown. */
export function useUpdateProfile() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (patch: UpdateProfileInput) =>
      updateProfile(patch, await getToken()),
    onSuccess: (user) => {
      queryClient.setQueryData(["profile", userId], user);
    },
  });
}
