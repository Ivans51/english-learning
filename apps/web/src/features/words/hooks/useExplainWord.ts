import { useAuth } from "@clerk/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { explainWord } from "../words.api";

/**
 * Requests the AI explanation for one word. The server returns the cached one
 * when it exists, so repeating this is cheap and never re-generates.
 */
export function useExplainWord() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (wordId: string) => explainWord(wordId, await getToken()),
    onSuccess: (word) => {
      queryClient.setQueryData(["word", userId, word.id], word);
      queryClient.invalidateQueries({ queryKey: ["words", userId] });
    },
  });
}
