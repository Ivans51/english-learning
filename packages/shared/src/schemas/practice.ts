import { z } from "zod";

/** POST /api/practice/tts — long enough for a 1-3 sentence tutor reply. */
export const ttsRequestSchema = z.object({
  text: z.string().trim().min(1).max(400),
});

export type TtsRequest = z.infer<typeof ttsRequestSchema>;
