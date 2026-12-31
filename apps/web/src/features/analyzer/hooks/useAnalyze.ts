import { useAuth } from "@clerk/react";
import type { AnalyzerRequest } from "@english-learning/shared";
import { useMutation } from "@tanstack/react-query";
import { analyzeText } from "../analyzer.api";

/** Analyzer call — never cached; every submit is a fresh AI request. */
export function useAnalyze() {
  const { getToken } = useAuth();

  return useMutation({
    mutationFn: async (input: AnalyzerRequest) =>
      analyzeText(input, await getToken()),
  });
}
