import { useAuth } from "@clerk/react";
import type { GenerateTopicInput } from "@english-learning/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { generateTopic } from "../topics.api";

/** Drafts a topic for the typed title with the AI and refreshes the list. */
export function useGenerateTopic() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: GenerateTopicInput) =>
      generateTopic(input, await getToken()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["topics", userId] });
    },
  });
}
