import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AudioButton } from "@/components/shared/AudioButton";
import { useLessons } from "@/features/lessons/hooks/useLessons";
import { useSubmitAnswer } from "@/features/lessons/hooks/useSubmitAnswer";
import { AnswerForm } from "@/features/lessons/components/AnswerForm";

export default function LessonDetailPage() {
  const { lessonId } = useParams();
  const navigate = useNavigate();
  const { data: lessons = [], isLoading } = useLessons();
  const submitMutation = useSubmitAnswer();
  const [justSubmitted, setJustSubmitted] = useState(false);

  const lesson = lessons.find((l) => l.id === lessonId) ?? null;

  if (isLoading) {
    return <p>Loading lesson…</p>;
  }

  if (!lesson) {
    return (
      <div className="space-y-4">
        <p className="text-muted-foreground">Lesson not found.</p>
        <Button variant="outline" onClick={() => navigate("/")}>
          ← All lessons
        </Button>
      </div>
    );
  }

  return (
    <article className="space-y-4">
      <Button variant="ghost" onClick={() => navigate("/")}>
        ← All lessons
      </Button>
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>{lesson.title}</CardTitle>
          <Badge variant="secondary">{lesson.level}</Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          {lesson.audioUrl && <AudioButton src={lesson.audioUrl} />}
          {justSubmitted ? (
            <p>Answer submitted — nice work!</p>
          ) : (
            <AnswerForm
              lessonId={lesson.id}
              onSubmit={(data) => {
                setJustSubmitted(true);
                submitMutation.mutate(
                  { lessonId: data.lessonId, answer: data.answer },
                  { onSuccess: () => setJustSubmitted(false) },
                );
              }}
            />
          )}
        </CardContent>
      </Card>
    </article>
  );
}
