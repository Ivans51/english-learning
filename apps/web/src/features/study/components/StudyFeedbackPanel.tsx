import type { AiEvaluation } from "@english-learning/shared";
import { ArrowRight, Check, RotateCcw, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface StudyFeedbackPanelProps {
  result: AiEvaluation;
  /**
   * What the student answered, when it isn't still visible above the panel
   * (Step 4's Whisper transcript — there is no answer box for speaking).
   * Empty string means nothing was heard.
   */
  userAnswer?: string;
  /** Shown after a failed attempt so the student can compare. */
  correctAnswer?: string;
  /** Redo this attempt; shown only on a failed result when provided. */
  onRetry?: () => void;
  onContinue: () => void;
}

/** Bottom panel shown after an exercise is evaluated, replacing the action bar. */
export function StudyFeedbackPanel({
  result,
  userAnswer,
  correctAnswer,
  onRetry,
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
        <div className="max-h-[45dvh] space-y-3 overflow-y-auto">
          {userAnswer !== undefined && (
            <div className="rounded-lg border bg-background/60 p-3">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {t("study.training.youSaid")}
              </p>
              <p className="mt-1 text-base font-medium">
                {userAnswer.trim()
                  ? `“${userAnswer.trim()}”`
                  : t("study.training.noSpeechHeard")}
              </p>
            </div>
          )}
          {correctAnswer && !result.isCorrect && (
            <div className="rounded-lg border bg-background/60 p-3">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {t("study.training.correctSentence")}
              </p>
              <p className="mt-1 text-base font-medium">“{correctAnswer}”</p>
            </div>
          )}
          <p className="text-base text-muted-foreground">
            {result.explanation}
          </p>
        </div>
        <div className="flex gap-2">
          {onRetry && !result.isCorrect && (
            <Button
              type="button"
              variant="outline"
              className="h-12 flex-1 text-base"
              onClick={onRetry}
            >
              <RotateCcw className="size-5" />
              {t("study.training.retryStep")}
            </Button>
          )}
          <Button
            type="button"
            className="h-12 flex-1 text-base"
            onClick={onContinue}
          >
            {t("study.training.continue")}
            <ArrowRight className="size-5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
