import {
  type TranslateRequest,
  type TranslateResponse,
  translateResponseSchema,
} from "@english-learning/shared";
import { apiJsonBody } from "@/lib/api";

/** POST /api/translate — AI translation (en <-> es). */
export async function translateText(
  input: TranslateRequest,
  token: string | null,
): Promise<TranslateResponse> {
  return apiJsonBody(
    "/api/translate",
    token,
    "POST",
    input,
    translateResponseSchema,
  );
}
