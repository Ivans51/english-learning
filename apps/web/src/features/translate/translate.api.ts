import type {
  TranslateRequest,
  TranslateResponse,
} from "@english-learning/shared";
import { apiJsonBody } from "@/lib/api";

/** POST /api/translate — AI translation (en <-> es). */
export async function translateText(
  input: TranslateRequest,
  token: string | null,
): Promise<TranslateResponse> {
  return apiJsonBody<TranslateResponse>("/api/translate", token, "POST", input);
}
