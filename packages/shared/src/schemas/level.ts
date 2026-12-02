import { z } from "zod";

/** CEFR level, shared across words, topics and the user profile. */
export const levelSchema = z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]);

export type Level = z.infer<typeof levelSchema>;
