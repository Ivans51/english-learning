import { useAuth } from "@clerk/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { submitAnswer } from "../lessons.api";

/** Submits an answer for a lesson and invalidates the lessons list on success. */
export function useSubmitAnswer() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { lessonId: string; answer: string }) =>
      submitAnswer(input.lessonId, input.answer, await getToken()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lessons", userId] });
    },
  });
}
