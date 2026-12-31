import { useAuth } from "@clerk/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { studyQueueQueryKey } from "@/features/vault/hooks/useVault";
import { getStudyQueue, submitStudyAnswer } from "../study.api";
import { invalidateStudyAfterAnswer } from "../study.helpers";

/** User-scoped queue query; disabled while signed out. */
export function useStudyQueue() {
  const { getToken, isSignedIn, userId } = useAuth();
  return useQuery({
    queryKey: studyQueueQueryKey(userId),
    queryFn: async () => getStudyQueue(await getToken()),
    enabled: !!isSignedIn && !!userId,
  });
}

/** Submit one answer and invalidate the user's queue + Vault on success. */
export function useSubmitStudyAnswer() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      exerciseId,
      answer,
    }: {
      exerciseId: string;
      answer: string;
    }) => submitStudyAnswer(exerciseId, answer, await getToken()),
    onSuccess: () => invalidateStudyAfterAnswer(queryClient, userId),
  });
}
