import {
  type AnalyzerRequest,
  type AnalyzerResponse,
  analyzerResponseSchema,
} from "@english-learning/shared";
import { apiJsonBody } from "@/lib/api";

/** POST /api/translate — one analyzer call returning translation + expressions. */
export async function analyzeText(
  input: AnalyzerRequest,
  token: string | null,
): Promise<AnalyzerResponse> {
  return apiJsonBody(
    "/api/translate",
    token,
    "POST",
    input,
    analyzerResponseSchema,
  );
}
