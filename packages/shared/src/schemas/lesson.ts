import { z } from "zod";

export const levelSchema = z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]);

export const lessonSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1).max(200),
  level: levelSchema,
  audioUrl: z
    .string()
    .url()
    .refine((u) => /^https?:\/\//i.test(u), {
      message: "audioUrl must use http(s)",
    })
    .optional(),
});

export const submitAnswerSchema = z.object({
  lessonId: z.string().uuid(),
  answer: z.string().min(1).max(5000),
});

export const profileSchema = z.object({
  clerkUserId: z.string().min(1).max(256),
  streak: z.number().int().nonnegative(),
});

export type Level = z.infer<typeof levelSchema>;
export type Lesson = z.infer<typeof lessonSchema>;
export type SubmitAnswer = z.infer<typeof submitAnswerSchema>;
export type Profile = z.infer<typeof profileSchema>;
