/**
 * Zod shapes of the JSON Mistral must return.
 *
 * They live in `@english-learning/shared` because the web renders the very same
 * stored JSON; this module is the API-side import point for them.
 */
export {
  aiExampleSchema,
  chatCorrectionSchema,
  chatReplySchema,
  completeWordResponseSchema,
  detectSourceResponseSchema,
  randomTopicBatchSchema,
  randomTopicResponseSchema,
  topicContentSchema,
  topicDraftSchema,
  translateResponseSchema,
  wordExplanationSchema,
} from "@english-learning/shared";
