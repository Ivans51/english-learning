import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";
import { Navigate, Route, Routes } from "react-router-dom";
import SignInView from "./views/SignInView";
import SignUpView from "./views/SignUpView";
import { AnswerForm } from "./components/AnswerForm";
import { getLessons, submitAnswer } from "./lib/api";
import type { Lesson } from "@english-learning/shared";
import { APP_NAME, APP_LOGO_PATH } from "@english-learning/shared";

export default function App() {
  const { getToken, isSignedIn } = useAuth();
  const queryClient = useQueryClient();
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [justSubmitted, setJustSubmitted] = useState(false);

  const { data: lessons = [], isLoading } = useQuery({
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
      <Routes>
        <Route path="/sign-in/*" element={<SignInView />} />
        <Route path="/sign-up/*" element={<SignUpView />} />
        <Route path="*" element={<Navigate to="/sign-in" replace />} />
      </Routes>
    );
  }

  const selectedLesson = lessons.find((l) => l.id === selectedLessonId) ?? null;

  const home = selectedLesson ? (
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
  ) : isLoading ? (
    <main style={{ padding: 24 }}>Loading lessons…</main>
  ) : (
    <main style={{ padding: 24 }}>
      <h1 style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <img src={APP_LOGO_PATH} alt={`${APP_NAME} logo`} width={32} height={32} />
        {APP_NAME}
      </h1>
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

  return (
    <Routes>
      <Route path="/sign-in/*" element={<Navigate to="/" replace />} />
      <Route path="/sign-up/*" element={<Navigate to="/" replace />} />
      <Route path="/" element={home} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
