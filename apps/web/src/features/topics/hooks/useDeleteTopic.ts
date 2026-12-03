import { useAuth } from "@clerk/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteTopic } from "../topics.api";

/** Deletes the student's own topic and refreshes the list. */
export function useDeleteTopic() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (slug: string) => deleteTopic(slug, await getToken()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["topics", userId] });
    },
  });
}
