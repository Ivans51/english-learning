import { useAuth } from "@clerk/react";
import type { CreateWordInput } from "@english-learning/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createWord } from "../words.api";

/** Registers a word for the signed-in student and refreshes their list. */
export function useRegisterWord() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateWordInput) =>
      createWord(input, await getToken()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["words", userId] });
    },
  });
}
