export * from "./schemas/analyzer";
export * from "./schemas/discovery";
export * from "./schemas/learning-items";
export * from "./schemas/level";
export * from "./schemas/linguistic";
export * from "./schemas/practice";
export * from "./schemas/provider";
export * from "./schemas/srs";
export * from "./schemas/study";
export * from "./schemas/user";

// ─── Temporary legacy compile shims ─────────────────────────────────────────
// The untouched frontend still imports these legacy shapes. Only the names it
// actually uses are exported; the backend must not import this section. These
// shims go away when the clean-slate frontend phases replace the old pages.

export type { TopicContent, WordExplanation } from "./schemas/ai";
export type { Category } from "./schemas/category";
export { categoriesResponseSchema } from "./schemas/category";
export type {
  ChatCorrection,
  ChatRequest,
  ChatStreamEvent,
  ChatTurn,
  RandomTopicResponse,
} from "./schemas/chat";
export { randomTopicResponseSchema } from "./schemas/chat";
export type {
  AiEvaluation,
  CompleteStudyInput,
  EvaluateExerciseInput,
  EvaluateSpeechResponse,
  ExplanationLanguage,
  StudyDifficulty,
  StudyMode,
  StudyPack,
  TranslationDirection,
  WordStatus,
} from "./schemas/legacy-study";
export {
  aiEvaluationSchema,
  evaluateSpeechResponseSchema,
  STUDY_PASS_AVERAGE,
  studyAverage,
  studyPackSchema,
} from "./schemas/legacy-study";
export type { GenerateTopicInput, Topic } from "./schemas/topic";
export {
  deleteTopicResponseSchema,
  generateTopicSchema,
  topicSchema,
  topicsResponseSchema,
} from "./schemas/topic";
export type { TranslateRequest, TranslateResponse } from "./schemas/translate";
export { translateResponseSchema } from "./schemas/translate";
export type {
  CompleteWordResponse,
  CreateWordInput,
  UpdateWordInput,
  Word,
  WordsQuery,
  WordsResponse,
} from "./schemas/word";
export {
  completeWordResponseSchema,
  deleteWordResponseSchema,
  studyRandomResponseSchema,
  wordSchema,
  wordsResponseSchema,
} from "./schemas/word";

// Global branding constants
export const APP_NAME = "English Learning";
