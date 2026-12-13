import { useAuth } from "@clerk/react";
import type { TranslateRequest } from "@english-learning/shared";
import { useMutation } from "@tanstack/react-query";
import { translateText } from "../translate.api";

/** AI translation. Not cached: every translate click is a fresh AI call. */
export function useTranslate() {
  const { getToken } = useAuth();

  return useMutation({
    mutationFn: async (input: TranslateRequest) =>
      translateText(input, await getToken()),
  });
}
