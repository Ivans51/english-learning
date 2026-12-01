import {
  type SubmitAnswer,
  submitAnswerSchema,
} from "@english-learning/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export function AnswerForm({
  lessonId,
  onSubmit,
}: {
  lessonId: string;
  onSubmit: (d: SubmitAnswer) => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SubmitAnswer>({
    resolver: zodResolver(submitAnswerSchema),
    defaultValues: { lessonId, answer: "" },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      <input type="hidden" {...register("lessonId")} />
      <Textarea {...register("answer")} placeholder="Your answer" rows={4} />
      {errors.answer && (
        <p className="text-sm text-destructive">{errors.answer.message}</p>
      )}
      <Button type="submit">Submit</Button>
    </form>
  );
}
