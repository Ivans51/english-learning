import { useAuth } from "@clerk/react";
import type {
  ChatMessage,
  PracticeChatResponse,
} from "@english-learning/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { practiceChat } from "../words.api";

/**
 * Phase B — the Mistral practice chat. Sends the in-state history; when the
 * tutor passes the word, the server credits the "context" check, so we refresh
 * the list to flip the card to "mastered".
 */
export function usePracticeChat() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      wordId,
      messages,
    }: {
      wordId: string;
      messages: ChatMessage[];
    }): Promise<PracticeChatResponse> =>
      practiceChat(wordId, { messages }, await getToken()),
    onSuccess: (result) => {
      if (result.passedValidation) {
        queryClient.invalidateQueries({ queryKey: ["words", userId] });
      }
    },
  });
}
