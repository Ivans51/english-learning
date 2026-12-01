import { useNavigate } from "react-router-dom";
import { useLessons } from "@/features/lessons/hooks/useLessons";
import { LessonCard } from "@/features/lessons/components/LessonCard";

export default function LessonsPage() {
  const { data: lessons = [], isLoading } = useLessons();
  const navigate = useNavigate();

  if (isLoading) {
    return <p>Loading lessons…</p>;
  }

  if (lessons.length === 0) {
    return <p className="text-muted-foreground">No lessons yet — check back soon.</p>;
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {lessons.map((lesson) => (
        <li key={lesson.id}>
          <LessonCard lesson={lesson} onSelect={(id) => navigate(`/lessons/${id}`)} />
        </li>
      ))}
    </ul>
  );
}
