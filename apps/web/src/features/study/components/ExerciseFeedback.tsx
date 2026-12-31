import type { StudyAnswerResponse } from "@english-learning/shared";
import { CheckCircle2, Volume2, XCircle } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { NextReviewLabel } from "@/features/vault/components/NextReviewLabel";
import { useSpeechAudio } from "@/hooks/useSpeechAudio";
import type { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

export function ExerciseFeedback({
  result,
  onNext,
  nextLabel,
}: {
  result: StudyAnswerResponse;
  onNext: () => void;
  nextLabel: string;
}) {
  const { t } = useTranslation();
  const { play } = useSpeechAudio();
  const [speaking, setSpeaking] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const playAnswer = async () => {
    if (speaking) return;
    setSpeaking(true);
    setAudioError(null);
    try {
      await play(result.correctAnswer, {
        onDone: () => setSpeaking(false),
      });
    } catch (err) {
      setSpeaking(false);
      setAudioError(
        (err as ApiError | undefined)?.message ??
          t("study.feedback.audioError"),
      );
    }
  };

  return (
    <section
      className={cn(
        "space-y-4 rounded-2xl border p-4",
        result.correct
          ? "border-primary/40 bg-primary/5"
          : "border-destructive/40 bg-destructive/10",
      )}
      role="status"
    >
      <div className="flex items-center gap-2">
        {result.correct ? (
          <CheckCircle2 className="size-6 text-primary" />
        ) : (
          <XCircle className="size-6 text-destructive" />
        )}
        <h3 className="text-lg font-semibold">
          {result.correct
            ? t("study.feedback.correct")
            : t("study.feedback.incorrect")}
        </h3>
      </div>

      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">
          {t("study.feedback.correctAnswer")}
        </p>
        <div className="flex items-center gap-2">
          <p className="text-base font-medium">{result.correctAnswer}</p>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 shrink-0 text-muted-foreground"
            aria-label={t("study.feedback.listenAria")}
            disabled={speaking}
            onClick={() => void playAnswer()}
          >
            <Volume2 className={cn("size-4", speaking && "animate-pulse")} />
          </Button>
        </div>
      </div>

      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">
          {t("study.feedback.explanation")}
        </p>
        <p className="text-base">{result.explanation}</p>
      </div>

      <div className="rounded-xl bg-background/70 p-3 text-sm">
        <span className="text-muted-foreground">
          {t("study.feedback.nextReview")}:{" "}
        </span>
        <NextReviewLabel
          nextReviewAt={result.srs.nextReviewAt}
          className="font-medium"
        />
      </div>

      {audioError && (
        <p className="text-sm text-destructive" role="alert">
          {audioError}
        </p>
      )}

      <Button type="button" className="h-12 w-full text-base" onClick={onNext}>
        {nextLabel}
      </Button>
    </section>
  );
}
