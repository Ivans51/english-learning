import type {
  CompleteWordResponse,
  CreateWordInput,
  UpdateWordInput,
  Word,
  WordsQuery,
  WordsResponse,
} from "@english-learning/shared";
import { apiJson, apiJsonBody } from "@/lib/api";

export async function getWords(
  query: Partial<WordsQuery>,
  token: string | null,
): Promise<WordsResponse> {
  const params = new URLSearchParams();
  if (query.category) params.set("category", query.category);
  if (query.q) params.set("q", query.q);
  if (query.scope) params.set("scope", query.scope);
  if (query.hideMastered) params.set("hideMastered", "true");
  if (query.page) params.set("page", String(query.page));
  if (query.limit) params.set("limit", String(query.limit));
  const qs = params.toString();

  return apiJson<WordsResponse>(`/api/words${qs ? `?${qs}` : ""}`, token);
}

/** "Registrar palabras" — the word becomes owned by the student. */
export async function createWord(
  input: CreateWordInput,
  token: string | null,
): Promise<Word> {
  return apiJsonBody<Word>("/api/words", token, "POST", input);
}

/** Deletes a word the student registered themselves. */
export async function deleteWord(
  wordId: string,
  token: string | null,
): Promise<{ success: boolean }> {
  return apiJson<{ success: boolean }>(`/api/words/${wordId}`, token, {
    method: "DELETE",
  });
}

/** Edits a word the student registered themselves. */
export async function updateWord(
  wordId: string,
  input: UpdateWordInput,
  token: string | null,
): Promise<Word> {
  return apiJsonBody<Word>(`/api/words/${wordId}`, token, "PATCH", input);
}

/** AI-complete a word's translation + phonetic (register dialog). */
export async function completeWord(
  term: string,
  categories: string[],
  token: string | null,
): Promise<CompleteWordResponse> {
  return apiJsonBody<CompleteWordResponse>(
    "/api/words/complete",
    token,
    "POST",
    { term, categories },
  );
}

/** Asks the server for the cached AI explanation (generated on first call). */
export async function explainWord(
  wordId: string,
  token: string | null,
): Promise<Word> {
  return apiJson<Word>(`/api/words/${wordId}/explain`, token, {
    method: "POST",
  });
}
