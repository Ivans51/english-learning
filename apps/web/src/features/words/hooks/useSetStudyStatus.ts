import { useAuth } from "@clerk/react";
import type { WordStatus } from "@english-learning/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { setStudyStatus } from "@/features/study/study.api";

/**
 * Manual status override (new / learning / mastered) from the words view.
 * Only `status` changes — graded `masteryScore` and `checksPassed` stay put.
 */
export function useSetStudyStatus() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      wordId,
      status,
    }: {
      wordId: string;
      status: WordStatus;
    }) => setStudyStatus(wordId, status, await getToken()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["words", userId] });
    },
  });
}
