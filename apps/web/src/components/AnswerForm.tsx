import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { submitAnswerSchema, type SubmitAnswer } from "@english-learning/shared";

export function AnswerForm({ lessonId, onSubmit }: { lessonId: string; onSubmit: (d: SubmitAnswer) => void }) {
  const { register, handleSubmit, formState: { errors } } = useForm<SubmitAnswer>({
    resolver: zodResolver(submitAnswerSchema),
    defaultValues: { lessonId, answer: "" },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <input type="hidden" {...register("lessonId")} />
      <textarea {...register("answer")} placeholder="Your answer" />
      {errors.answer && <p>{errors.answer.message}</p>}
      <button type="submit">Submit</button>
    </form>
  );
}
