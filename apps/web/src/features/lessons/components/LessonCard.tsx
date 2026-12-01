import type { Lesson } from "@english-learning/shared";
import { AudioButton } from "@/components/shared/AudioButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Presentational lesson card: receives plain data and callbacks only —
 * no Clerk, TanStack Query, or API knowledge (the "dumb screen" rule).
 */
export function LessonCard({
  lesson,
  onSelect,
}: {
  lesson: Lesson;
  onSelect: (lessonId: string) => void;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle>{lesson.title}</CardTitle>
        <Badge variant="secondary">{lesson.level}</Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        {lesson.audioUrl && <AudioButton src={lesson.audioUrl} />}
        <Button variant="outline" onClick={() => onSelect(lesson.id)}>
          Open lesson
        </Button>
      </CardContent>
    </Card>
  );
}
