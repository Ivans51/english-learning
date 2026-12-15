import type { AiEvaluation } from "@english-learning/shared";
import { ArrowRight, Check, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface StudyFeedbackPanelProps {
  result: AiEvaluation;
  /** Shown after a failed dictation so the student can compare. */
  correctAnswer?: string;
  onContinue: () => void;
}

/** Bottom panel shown after an exercise is evaluated, replacing the action bar. */
export function StudyFeedbackPanel({
  result,
  correctAnswer,
  onContinue,
}: StudyFeedbackPanelProps) {
  const { t } = useTranslation();

  return (
    <div
      className={cn(
        "shrink-0 border-t px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:rounded-xl md:border md:pb-3",
        result.isCorrect
          ? "border-emerald-500/40 bg-emerald-500/10"
          : "border-amber-500/40 bg-amber-500/10",
      )}
    >
      <div className="mx-auto w-full max-w-2xl space-y-3">
        <p className="flex items-center gap-2 text-base font-semibold">
          {result.isCorrect ? (
            <>
              <Check className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              {t("study.training.correct")}
            </>
          ) : (
            <>
              <X className="size-5 shrink-0 text-amber-600 dark:text-amber-400" />
              {t("study.training.incorrect")}
            </>
          )}
          <span className="tabular-nums">
            {t("study.training.scoreOf", { score: result.score })}
          </span>
        </p>
        <div className="max-h-[45dvh] overflow-y-auto">
          <p className="text-base text-muted-foreground">
            {result.explanation}
          </p>
        </div>
        {correctAnswer && !result.isCorrect && (
          <div className="rounded-lg border bg-background/60 p-3">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {t("study.training.correctSentence")}
            </p>
            <p className="mt-1 text-base font-medium">“{correctAnswer}”</p>
          </div>
        )}
        <Button
          type="button"
          className="h-12 w-full text-base"
          onClick={onContinue}
        >
          {t("study.training.continue")}
          <ArrowRight className="size-5" />
        </Button>
      </div>
    </div>
  );
}
