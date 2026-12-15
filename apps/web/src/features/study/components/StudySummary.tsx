import type { StudyMode, Word } from "@english-learning/shared";
import { STUDY_PASS_AVERAGE } from "@english-learning/shared";
import { ArrowRight, BadgeCheck, Check, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MODES, type Scores, TAB_ICONS } from "../constants";

interface StudySummaryProps {
  word: Word;
  scores: Scores;
  average: number;
  completing: boolean;
  error: string | null;
  onComplete: () => void;
  onRetryStep: (mode: StudyMode) => void;
  onSkip: () => void;
}

export function StudySummary({
  word,
  scores,
  average,
  completing,
  error,
  onComplete,
  onRetryStep,
  onSkip,
}: StudySummaryProps) {
  const { t } = useTranslation();
  const passed = average >= STUDY_PASS_AVERAGE;
  const stepsBelow = MODES.filter(
    (mode) => scores[mode] < STUDY_PASS_AVERAGE,
  ).length;
  const isMastered = word.progress?.status === "mastered";
  const meta = [word.phonetic, word.level, word.category?.name]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:overflow-visible md:px-0 md:py-6">
        <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-6 py-4 text-center">
          <div className="space-y-1">
            <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
              {t("study.training.summaryTitle")}
            </p>
            <h2 className="break-words text-3xl font-bold tracking-tight">
              {word.term}
            </h2>
            {meta && (
              <p className="break-words text-sm text-muted-foreground">
                {meta}
              </p>
            )}
            {isMastered && (
              <p className="inline-flex items-center gap-1 text-sm font-medium text-emerald-600 dark:text-emerald-400">
                <BadgeCheck className="size-4" />
                {t("study.training.alreadyMastered")}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <p
              className={cn(
                "text-6xl font-bold tabular-nums",
                passed
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-amber-600 dark:text-amber-400",
              )}
            >
              {average}
              <span className="text-2xl font-medium text-muted-foreground">
                /100
              </span>
            </p>
            <p className="text-base text-muted-foreground">
              {passed
                ? stepsBelow === 0
                  ? t("study.training.summaryPassed")
                  : t("study.training.summaryPassedPartial", {
                      count: stepsBelow,
                    })
                : t("study.training.summaryBelowPass", { avg: average })}
            </p>
          </div>

          <div className="grid w-full max-w-sm grid-cols-2 gap-2">
            {MODES.map((mode) => {
              const Icon = TAB_ICONS[mode];
              const score = scores[mode];
              const stepPassed = score >= STUDY_PASS_AVERAGE;
              const label = t(`study.training.tabs.${mode}`);
              const content = (
                <>
                  <span className="flex items-center gap-1.5 text-sm font-medium">
                    <Icon className="size-4" />
                    {label}
                  </span>
                  <span
                    className={cn(
                      "flex items-center justify-between gap-2 text-base font-semibold tabular-nums",
                      stepPassed
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-amber-600 dark:text-amber-400",
                    )}
                  >
                    {score}
                    {stepPassed ? (
                      <Check className="size-4" />
                    ) : (
                      <RotateCcw className="size-4" />
                    )}
                  </span>
                </>
              );

              return stepPassed ? (
                <div
                  key={mode}
                  className="flex flex-col gap-1 rounded-xl border px-3 py-2 text-left"
                >
                  {content}
                </div>
              ) : (
                <button
                  key={mode}
                  type="button"
                  disabled={completing}
                  onClick={() => onRetryStep(mode)}
                  aria-label={`${t("study.training.retryStep")}: ${label}`}
                  className="flex flex-col gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-left transition hover:bg-amber-500/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
                >
                  {content}
                  <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                    {t("study.training.retryStep")}
                  </span>
                </button>
              );
            })}
          </div>

          {stepsBelow > 0 && (
            <p className="max-w-sm text-sm text-muted-foreground">
              {t("study.training.retryHint")}
            </p>
          )}

          {error && <p className="text-base text-destructive">{error}</p>}
        </div>
      </div>

      <footer className="shrink-0 border-t bg-background/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:rounded-xl md:border md:pb-3">
        <div className="mx-auto w-full max-w-2xl">
          {passed ? (
            <div className="space-y-2">
              <Button
                type="button"
                className="h-12 w-full text-base"
                disabled={completing}
                onClick={onComplete}
              >
                {completing
                  ? t("study.training.completing")
                  : t("study.training.completeAndNext")}
                {!completing && <ArrowRight className="size-5" />}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full text-base"
                disabled={completing}
                onClick={onSkip}
              >
                {t("study.training.nextOnly")}
                <ArrowRight className="size-4" />
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="h-12 w-full text-base"
              onClick={onSkip}
            >
              {t("study.training.skipWord")}
              <ArrowRight className="size-5" />
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
