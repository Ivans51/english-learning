import type {
  TranslateRequest,
  TranslateResponse,
} from "@english-learning/shared";
import { apiFetch } from "@/lib/api";

/** POST /api/translate — AI translation (en <-> es). */
export async function translateText(
  input: TranslateRequest,
  token: string | null,
): Promise<TranslateResponse> {
  const res = await apiFetch("/api/translate", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return (await res.json()) as TranslateResponse;
}
