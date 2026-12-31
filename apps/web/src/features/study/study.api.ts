import {
  aiEvaluationSchema,
  type AiEvaluation,
  type CompleteStudyInput,
  evaluateSpeechResponseSchema,
  type EvaluateExerciseInput,
  type EvaluateSpeechResponse,
  type ExplanationLanguage,
  type Level,
  type StudyDifficulty,
  type StudyPack,
  studyPackSchema,
  studyRandomResponseSchema,
  type TranslationDirection,
  type Word,
  wordSchema,
  type WordStatus,
} from "@english-learning/shared";
import { apiJson, apiJsonBody } from "@/lib/api";

export interface StudyFilterParams {
  category?: string;
  level?: Level | "all";
  wordId?: string;
}

/** GET /api/study/random — batch of words to train without waiting per word. */
export async function getRandomStudyWords(
  filter: StudyFilterParams,
  excludeIds: string[],
  token: string | null,
  limit = 10,
): Promise<Word[]> {
  const params = new URLSearchParams();
  params.set("category", filter.category || "all");
  params.set("level", filter.level ?? "all");
  params.set("limit", String(limit));
  if (excludeIds.length > 0) params.set("excludeIds", excludeIds.join(","));
  if (filter.wordId) params.set("wordId", filter.wordId);
  const data = await apiJson(
    `/api/study/random?${params.toString()}`,
    token,
    studyRandomResponseSchema,
  );
  return data.words;
}

/** POST /api/study/:wordId/pack — one call seeds translation/dictation/speaking. */
export async function getStudyPack(
  wordId: string,
  token: string | null,
  direction?: TranslationDirection,
  refresh = false,
  level?: Level,
  difficulty?: StudyDifficulty,
): Promise<StudyPack> {
  const params = new URLSearchParams();
  if (direction) params.set("direction", direction);
  if (refresh) params.set("refresh", "1");
  if (level) params.set("level", level);
  if (difficulty) params.set("difficulty", difficulty);
  const qs = params.toString() ? `?${params.toString()}` : "";
  return apiJson(`/api/study/${wordId}/pack${qs}`, token, studyPackSchema, {
    method: "POST",
  });
}

/** Tabs 1–3: Mistral grades into { isCorrect, score, explanation }. */
export async function evaluateExercise(
  wordId: string,
  input: EvaluateExerciseInput,
  token: string | null,
): Promise<AiEvaluation> {
  return apiJsonBody(
    `/api/study/${wordId}/evaluate`,
    token,
    "POST",
    input,
    aiEvaluationSchema,
  );
}

/** Tab 4: Whisper transcript + Mistral grade. */
export async function evaluateSpeech(
  wordId: string,
  audioBlob: Blob,
  expectedSentence: string,
  token: string | null,
  language?: ExplanationLanguage,
  level?: Level,
  difficulty?: StudyDifficulty,
): Promise<EvaluateSpeechResponse> {
  const form = new FormData();
  const extension = audioBlob.type.includes("mp4")
    ? "m4a"
    : audioBlob.type.includes("ogg")
      ? "ogg"
      : "webm";
  form.append("audio", audioBlob, `recording.${extension}`);
  form.append("expectedSentence", expectedSentence);
  if (language) form.append("language", language);
  if (level) form.append("level", level);
  if (difficulty) form.append("difficulty", difficulty);
  return apiJson(
    `/api/study/${wordId}/evaluate-speech`,
    token,
    evaluateSpeechResponseSchema,
    {
      method: "POST",
      body: form,
    },
  );
}

/** Manual status toggle from the word box (mastered ⇄ new). */
export async function setStudyStatus(
  wordId: string,
  status: WordStatus,
  token: string | null,
): Promise<Word> {
  return apiJsonBody(
    `/api/study/${wordId}/status`,
    token,
    "POST",
    { status },
    wordSchema,
  );
}

/** Persist completion (average >= 60 checked again server-side). */
export async function completeStudy(
  wordId: string,
  scores: CompleteStudyInput["scores"],
  token: string | null,
): Promise<Word> {
  return apiJsonBody(
    `/api/study/${wordId}/complete`,
    token,
    "POST",
    { scores },
    wordSchema,
  );
}
