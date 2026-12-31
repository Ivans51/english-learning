import {
  type StudyAnswerResponse,
  type StudyExercisePublic,
  type StudyQueueResponse,
  studyAnswerResponseSchema,
  studyExercisePublicSchema,
  studyQueueResponseSchema,
} from "@english-learning/shared";
import { apiJson, apiJsonBody } from "@/lib/api";

/** GET /api/study/queue — due items capped by the daily review limit. */
export async function getStudyQueue(
  token: string | null,
): Promise<StudyQueueResponse> {
  return apiJson("/api/study/queue", token, studyQueueResponseSchema);
}

/**
 * POST /api/study/:itemId/exercise — reuse or generate one exercise. Pass
 * `refresh: true` to supersede an active pending exercise (`?refresh=1`).
 */
export async function generateStudyExercise(
  itemId: string,
  token: string | null,
  options: { refresh?: boolean } = {},
): Promise<StudyExercisePublic> {
  const query = options.refresh ? "?refresh=1" : "";
  return apiJson(
    `/api/study/${encodeURIComponent(itemId)}/exercise${query}`,
    token,
    studyExercisePublicSchema,
    { method: "POST" },
  );
}

/** POST /api/study/exercises/:exerciseId/answer — deterministic grading + SRS. */
export async function submitStudyAnswer(
  exerciseId: string,
  answer: string,
  token: string | null,
): Promise<StudyAnswerResponse> {
  return apiJsonBody(
    `/api/study/exercises/${encodeURIComponent(exerciseId)}/answer`,
    token,
    "POST",
    { answer },
    studyAnswerResponseSchema,
  );
}
