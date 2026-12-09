import { useAuth } from "@clerk/react";
import type { UpdateWordInput } from "@english-learning/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateWord } from "../words.api";

/** Edits one of the student's own words and refreshes their list. */
export function useUpdateWord() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      wordId,
      input,
    }: {
      wordId: string;
      input: UpdateWordInput;
    }) => updateWord(wordId, input, await getToken()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["words", userId] });
    },
  });
}
