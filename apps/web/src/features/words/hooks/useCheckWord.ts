import { useAuth } from "@clerk/react";
import type { ProgressCheckInput } from "@english-learning/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { checkWord } from "../words.api";

/**
 * Records a locally-graded challenge result (Phase A). The server returns the
 * updated word (with new mastery), so we patch the cache and refresh the list.
 */
export function useCheckWord() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      wordId,
      input,
    }: {
      wordId: string;
      input: ProgressCheckInput;
    }) => checkWord(wordId, input, await getToken()),
    onSuccess: (word) => {
      queryClient.setQueryData(["word", userId, word.id], word);
      queryClient.invalidateQueries({ queryKey: ["words", userId] });
    },
  });
}
