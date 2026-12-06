import { useAuth } from "@clerk/react";
import type { CreateWordInput } from "@english-learning/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ApiError } from "@/lib/api";
import { createWord } from "../words.api";

export type BulkWordResult = {
  term: string;
  status: "added" | "exists" | "error";
  message?: string;
};

/**
 * Registers several words at once. Each word is saved independently, so a
 * duplicate or a failure on one term never blocks the rest. Reuses the
 * single-word endpoint, which already enforces per-user duplicate detection.
 */
export function useBulkRegisterWords() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      inputs: CreateWordInput[],
    ): Promise<BulkWordResult[]> => {
      const token = await getToken();
      return Promise.all(
        inputs.map(async (input): Promise<BulkWordResult> => {
          try {
            await createWord(input, token);
            return { term: input.term, status: "added" };
          } catch (err) {
            const apiErr = err as ApiError;
            if (apiErr.code === "WORD_EXISTS") {
              return { term: input.term, status: "exists" };
            }
            return {
              term: input.term,
              status: "error",
              message: apiErr.message,
            };
          }
        }),
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["words", userId] });
    },
  });
}
