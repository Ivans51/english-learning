import type {
  CheckType,
  CompleteWordResponse,
  CreateWordInput,
  PracticeChatRequest,
  PracticeChatResponse,
  PracticeSentence,
  ProgressCheckInput,
  UpdateWordInput,
  Word,
  WordsQuery,
  WordsResponse,
} from "@english-learning/shared";
import { apiFetch } from "@/lib/api";

export async function getWords(
  query: Partial<WordsQuery>,
  token: string | null,
): Promise<WordsResponse> {
  const params = new URLSearchParams();
  if (query.category) params.set("category", query.category);
  if (query.q) params.set("q", query.q);
  if (query.scope) params.set("scope", query.scope);
  if (query.page) params.set("page", String(query.page));
  if (query.limit) params.set("limit", String(query.limit));
  const qs = params.toString();

  const res = await apiFetch(`/api/words${qs ? `?${qs}` : ""}`, token);
  return (await res.json()) as WordsResponse;
}

/** "Registrar palabras" — the word becomes owned by the student. */
export async function createWord(
  input: CreateWordInput,
  token: string | null,
): Promise<Word> {
  const res = await apiFetch("/api/words", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return (await res.json()) as Word;
}

/** Deletes a word the student registered themselves. */
export async function deleteWord(
  wordId: string,
  token: string | null,
): Promise<{ success: boolean }> {
  const res = await apiFetch(`/api/words/${wordId}`, token, {
    method: "DELETE",
  });
  return (await res.json()) as { success: boolean };
}

/** Edits a word the student registered themselves. */
export async function updateWord(
  wordId: string,
  input: UpdateWordInput,
  token: string | null,
): Promise<Word> {
  const res = await apiFetch(`/api/words/${wordId}`, token, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return (await res.json()) as Word;
}

/** AI-complete a word's translation + phonetic (register dialog). */
export async function completeWord(
  term: string,
  categories: string[],
  token: string | null,
): Promise<CompleteWordResponse> {
  const res = await apiFetch("/api/words/complete", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ term, categories }),
  });
  return (await res.json()) as CompleteWordResponse;
}

/** Asks the server for the cached AI explanation (generated on first call). */
export async function explainWord(
  wordId: string,
  token: string | null,
): Promise<Word> {
  const res = await apiFetch(`/api/words/${wordId}/explain`, token, {
    method: "POST",
  });
  return (await res.json()) as Word;
}

/** Records a locally-graded challenge result (Phase A — free). */
export async function checkWord(
  wordId: string,
  input: ProgressCheckInput,
  token: string | null,
): Promise<Word> {
  const res = await apiFetch(`/api/words/${wordId}/check`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return (await res.json()) as Word;
}

/** Set the persisted check set for one word — used when a study session completes. */
export async function setProgress(
  wordId: string,
  checks: CheckType[],
  token: string | null,
): Promise<Word> {
  const res = await apiFetch(`/api/words/${wordId}/progress`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ checks }),
  });
  return (await res.json()) as Word;
}

/** Phase B — the Mistral practice chat for one word. */
export async function practiceChat(
  wordId: string,
  input: PracticeChatRequest,
  token: string | null,
): Promise<PracticeChatResponse> {
  const res = await apiFetch(`/api/words/${wordId}/practice-chat`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return (await res.json()) as PracticeChatResponse;
}

/** A random example sentence that uses the word (Mistral). */
export async function getPracticeSentence(
  wordId: string,
  token: string | null,
): Promise<PracticeSentence> {
  const res = await apiFetch(`/api/words/${wordId}/practice-sentence`, token, {
    method: "POST",
  });
  return (await res.json()) as PracticeSentence;
}
