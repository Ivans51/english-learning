/**
 * Zod shapes of the JSON Mistral must return.
 *
 * They live in `@english-learning/shared` because the web renders the very same
 * stored JSON; this module is the API-side import point for them.
 */
export {
  aiExampleSchema,
  checkMeaningResponseSchema,
  completeWordResponseSchema,
  practiceChatResponseSchema,
  practiceSentenceSchema,
  progressSetSchema,
  randomTopicResponseSchema,
  topicContentSchema,
  topicDraftSchema,
  wordExplanationSchema,
} from "@english-learning/shared";
