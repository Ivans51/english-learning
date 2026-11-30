import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SignInButton, useAuth } from "@clerk/react";
import { AnswerForm } from "./components/AnswerForm";
import { getLessons, submitAnswer } from "./lib/api";
import type { Lesson } from "@english-learning/shared";

export default function App() {
  const { getToken, isSignedIn } = useAuth();
  const queryClient = useQueryClient();
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [justSubmitted, setJustSubmitted] = useState(false);

  const { data: lessons = [], isLoading, refetch } = useQuery({
    queryKey: ["lessons"],
    queryFn: async () => {
      const token = await getToken();
      return getLessons(token);
    },
    enabled: !!isSignedIn,
  });

  const submitMutation = useMutation({
    mutationFn: async (input: { lessonId: string; answer: string }) => {
      const token = await getToken();
      return submitAnswer(input.lessonId, input.answer, token);
    },
    onSuccess: () => {
      setJustSubmitted(false);
      queryClient.invalidateQueries({ queryKey: ["lessons"] });
    },
  });

  if (!isSignedIn) {
    return (
      <main style={{ padding: 24 }}>
        <h1>English Learning</h1>
        <SignInButton mode="modal">
          <button type="button">Sign in</button>
        </SignInButton>
      </main>
    );
  }

  const selectedLesson = lessons.find((l) => l.id === selectedLessonId) ?? null;

  if (selectedLesson) {
    return (
      <main style={{ padding: 24 }}>
        <button type="button" onClick={() => setSelectedLessonId(null)}>
          ← All lessons
        </button>
        <h1>{selectedLesson.title}</h1>
        <p>Level: {selectedLesson.level}</p>
        {selectedLesson.audioUrl && <audio controls src={selectedLesson.audioUrl} style={{ width: "100%" }} />}
        {justSubmitted ? (
          <p>Answer submitted — nice work!</p>
        ) : (
          <AnswerForm
            lessonId={selectedLesson.id}
            onSubmit={(data) => {
              setJustSubmitted(true);
              submitMutation.mutate({ lessonId: data.lessonId, answer: data.answer });
            }}
          />
        )}
      </main>
    );
  }

  if (isLoading) return <main style={{ padding: 24 }}>Loading lessons…</main>;

  return (
    <main style={{ padding: 24 }}>
      <h1>English Learning</h1>
      <ul>
        {lessons.map((l: Lesson) => (
          <li key={l.id}>
            <button type="button" onClick={() => { setSelectedLessonId(l.id); setJustSubmitted(false); }}>
              {l.title} — {l.level}
            </button>
            {l.audioUrl && <audio controls src={l.audioUrl} style={{ width: "100%" }} />}
          </li>
        ))}
      </ul>
    </main>
  );
}
