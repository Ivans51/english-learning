import { useAuth } from "@clerk/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteWord } from "../words.api";

/** Deletes one of the student's own words and refreshes their list. */
export function useDeleteWord() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (wordId: string) => deleteWord(wordId, await getToken()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["words", userId] });
    },
  });
}
