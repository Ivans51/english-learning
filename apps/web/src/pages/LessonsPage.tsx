import { useNavigate } from "react-router-dom";
import { LessonCard } from "@/features/lessons/components/LessonCard";
import { useLessons } from "@/features/lessons/hooks/useLessons";
import type { ApiError } from "@/lib/api";

export default function LessonsPage() {
  const { data: lessons = [], isLoading, error } = useLessons();
  const navigate = useNavigate();

  if (isLoading) {
    return <p>Loading lessons…</p>;
  }

  // A failed fetch is not an empty list. Without this branch a dead API or a
  // 429 rendered "No lessons yet", hiding the actual problem.
  if (error) {
    return (
      <div className="space-y-1">
        <p className="text-destructive">Could not load lessons.</p>
        <p className="text-sm text-muted-foreground">
          {(error as ApiError).message}
        </p>
      </div>
    );
  }

  if (lessons.length === 0) {
    return (
      <p className="text-muted-foreground">No lessons yet — check back soon.</p>
    );
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {lessons.map((lesson) => (
        <li key={lesson.id}>
          <LessonCard
            lesson={lesson}
            onSelect={(id) => navigate(`/lessons/${id}`)}
          />
        </li>
      ))}
    </ul>
  );
}
