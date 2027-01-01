import { useAuth } from "@clerk/react";
import type {
  StudyAnswerResponse,
  StudyExercisePublic,
  StudyOptionId,
  StudyQueueItem,
} from "@english-learning/shared";
import { Loader2, RefreshCw, SkipForward } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ProviderRequiredState } from "@/components/shared/ProviderRequiredState";
import { Button } from "@/components/ui/button";
import { useNoActiveProvider } from "@/features/profile/hooks/useProviders";
import { ClozeChoice } from "@/features/study/components/ClozeChoice";
import { ExerciseFeedback } from "@/features/study/components/ExerciseFeedback";
import { ExerciseShell } from "@/features/study/components/ExerciseShell";
import { MultipleChoice } from "@/features/study/components/MultipleChoice";
import { ShortAnswer } from "@/features/study/components/ShortAnswer";
import { StudyQueueHeader } from "@/features/study/components/StudyQueueHeader";
import { StudySummary } from "@/features/study/components/StudySummary";
import {
  useStudyQueue,
  useSubmitStudyAnswer,
} from "@/features/study/hooks/useStudy";
import { generateStudyExercise } from "@/features/study/study.api";
import {
  classifyStudyError,
  type StudySessionCounts,
} from "@/features/study/study.helpers";
import type { ApiError } from "@/lib/api";

interface StudySessionState {
  items: StudyQueueItem[];
  index: number;
  counts: StudySessionCounts;
}

const EMPTY_COUNTS: StudySessionCounts = {
  answered: 0,
  correct: 0,
  incorrect: 0,
  skipped: 0,
};

/** Study session: due queue, one generated exercise at a time, SRS feedback. */
export default function StudyPage() {
  const { t } = useTranslation();
  const { getToken } = useAuth();
  const {
    data: queue,
    isLoading: queueLoading,
    error: queueError,
    refetch,
  } = useStudyQueue();
  const submitMutation = useSubmitStudyAnswer();
  const { noActiveProvider } = useNoActiveProvider();

  const [session, setSession] = useState<StudySessionState | null>(null);
  const [exercise, setExercise] = useState<StudyExercisePublic | null>(null);
  const [exerciseLoading, setExerciseLoading] = useState(false);
  const [exerciseError, setExerciseError] = useState<ApiError | null>(null);
  const [selectedOptionId, setSelectedOptionId] =
    useState<StudyOptionId | null>(null);
  const [shortAnswer, setShortAnswer] = useState("");
  const [result, setResult] = useState<StudyAnswerResponse | null>(null);
  const [submitError, setSubmitError] = useState<ApiError | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const requestRef = useRef(0);
  const submitLockRef = useRef(false);
  const completedItemIdRef = useRef<string | null>(null);
  const currentItem =
    session && session.index < session.items.length
      ? session.items[session.index]
      : undefined;
  const hasNextItem = session
    ? session.index + 1 < session.items.length
    : false;

  // Snapshot the due items once per session so queue refreshes after each
  // answer update the header without reshuffling the items being reviewed.
  useEffect(() => {
    if (session !== null || !queue || queue.items.length === 0) return;
    setSession({ items: queue.items, index: 0, counts: EMPTY_COUNTS });
  }, [queue, session]);

  const loadExercise = useCallback(
    async (itemId: string, refresh: boolean) => {
      const request = ++requestRef.current;
      setExerciseLoading(true);
      setExerciseError(null);
      setExercise(null);
      setSelectedOptionId(null);
      setShortAnswer("");
      setResult(null);
      setSubmitError(null);
      submitLockRef.current = false;
      try {
        const next = await generateStudyExercise(itemId, await getToken(), {
          refresh,
        });
        if (request !== requestRef.current) return;
        setExercise(next);
      } catch (err) {
        if (request !== requestRef.current) return;
        setExerciseError(err as ApiError);
      } finally {
        if (request === requestRef.current) setExerciseLoading(false);
      }
    },
    [getToken],
  );

  const currentItemId = currentItem?.id;
  useEffect(() => {
    if (!currentItemId) return;
    if (completedItemIdRef.current === currentItemId) return;
    if (noActiveProvider) {
      setExerciseLoading(false);
      setExerciseError(null);
      return;
    }
    void loadExercise(currentItemId, false);
    return () => {
      requestRef.current += 1;
    };
  }, [currentItemId, loadExercise, noActiveProvider]);

  const errorMessage = (error: ApiError | null) => {
    switch (classifyStudyError(error)) {
      case "ai":
        return t("study.errors.aiFailed");
      case "no_provider":
        return t("aiProviderRequired.title");
      case "rate_limited":
        return t("study.errors.rateLimited");
      case "expired":
        return t("study.errors.expired");
      case "not_found":
        return t("study.errors.notFound");
      default:
        return error?.message || t("study.errors.unknown");
    }
  };

  const resetExerciseUi = () => {
    requestRef.current += 1;
    submitLockRef.current = false;
    completedItemIdRef.current = null;
    setExercise(null);
    setExerciseLoading(false);
    setExerciseError(null);
    setSelectedOptionId(null);
    setShortAnswer("");
    setResult(null);
    setSubmitError(null);
  };

  const advance = () => {
    resetExerciseUi();
    setSession((current) =>
      current ? { ...current, index: current.index + 1 } : current,
    );
  };

  const skip = () => {
    if (!hasNextItem) return;
    resetExerciseUi();
    setSession((current) =>
      current
        ? {
            ...current,
            index: current.index + 1,
            counts: { ...current.counts, skipped: current.counts.skipped + 1 },
          }
        : current,
    );
  };

  const submitAnswer = async (answer: string) => {
    if (
      !exercise ||
      !currentItem ||
      submitLockRef.current ||
      submitting ||
      result
    ) {
      return;
    }
    submitLockRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const response = await submitMutation.mutateAsync({
        exerciseId: exercise.id,
        answer,
      });
      completedItemIdRef.current = currentItem.id;
      setResult(response);
      setSession((current) =>
        current
          ? {
              ...current,
              counts: {
                ...current.counts,
                answered: current.counts.answered + 1,
                correct: current.counts.correct + (response.correct ? 1 : 0),
                incorrect:
                  current.counts.incorrect + (response.correct ? 0 : 1),
              },
            }
          : current,
      );
    } catch (err) {
      setSubmitError(err as ApiError);
      submitLockRef.current = false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestart = async () => {
    const refreshed = await refetch();
    if (!refreshed.data) return;
    completedItemIdRef.current = null;
    if (refreshed.data.items.length === 0) {
      setSession(null);
      return;
    }
    resetExerciseUi();
    setSession({
      items: refreshed.data.items,
      index: 0,
      counts: EMPTY_COUNTS,
    });
  };

  if (queueLoading && !queue) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-base text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
        {t("study.loadingQueue")}
      </div>
    );
  }

  if (queueError && !queue) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-4 py-6">
        <div
          role="alert"
          className="space-y-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4"
        >
          <p className="text-base text-destructive">
            {t("study.errors.queueFailed")}
          </p>
          <Button
            type="button"
            variant="outline"
            className="h-11 text-base"
            onClick={() => void refetch()}
          >
            {t("study.retry")}
          </Button>
        </div>
      </div>
    );
  }

  if (!session && queue) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-5 py-2">
        <StudyQueueHeader queue={queue} />
        {queue.reason === "DAILY_LIMIT_REACHED" ? (
          <section className="space-y-3 rounded-2xl border bg-card p-5">
            <h3 className="text-xl font-semibold">
              {t("study.empty.dailyLimitTitle")}
            </h3>
            <p className="text-base text-muted-foreground">
              {t("study.empty.dailyLimitDesc")}
            </p>
          </section>
        ) : (
          <section className="space-y-3 rounded-2xl border bg-card p-5">
            <h3 className="text-xl font-semibold">
              {t("study.empty.noDueTitle")}
            </h3>
            <p className="text-base text-muted-foreground">
              {t("study.empty.noDueDesc")}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button asChild className="h-11 flex-1 text-base">
                <Link to="/translate">{t("study.empty.analyze")}</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-11 flex-1 text-base"
              >
                <Link to="/discover">{t("study.empty.discover")}</Link>
              </Button>
            </div>
          </section>
        )}
      </div>
    );
  }

  if (!session) return null;

  if (session.index >= session.items.length) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-5 py-2">
        {queue && <StudyQueueHeader queue={queue} />}
        <StudySummary session={session.counts} onRestart={handleRestart} />
      </div>
    );
  }

  if (!currentItem) return null;

  const canSubmitChoice = !!selectedOptionId && !submitting && !result;
  const submitErrorKind = classifyStudyError(submitError);
  const exerciseErrorKind = classifyStudyError(exerciseError);
  // Keep a completed item's feedback visible and countable once, even if the
  // provider list changes before the user advances to the next item.
  const needsProvider =
    !result && (noActiveProvider || exerciseErrorKind === "no_provider");

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 py-2">
      {queue && <StudyQueueHeader queue={queue} />}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted-foreground">
          {t("study.progress.itemOf", {
            current: session.index + 1,
            total: session.items.length,
          })}
        </p>
        {!result && hasNextItem && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-9 gap-1.5 px-2 text-sm text-muted-foreground"
            onClick={skip}
            disabled={submitting}
          >
            {t("study.exercise.skip")}
            <SkipForward className="size-4" />
          </Button>
        )}
      </div>

      {needsProvider && <ProviderRequiredState />}

      {exerciseLoading && !needsProvider && (
        <div
          className="flex items-center justify-center gap-2 rounded-2xl border bg-card p-8 text-base text-muted-foreground"
          role="status"
        >
          <Loader2 className="size-5 animate-spin" />
          {t("study.exercise.generating")}
        </div>
      )}

      {!exerciseLoading && !needsProvider && exerciseError && (
        <div
          role="alert"
          className="space-y-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4"
        >
          <p className="text-base text-destructive">
            {errorMessage(exerciseError)}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11 gap-1.5 text-base"
              onClick={() => void loadExercise(currentItem.id, true)}
            >
              <RefreshCw className="size-4" />
              {t("study.retry")}
            </Button>
            {hasNextItem && (
              <Button
                type="button"
                variant="ghost"
                className="h-11 text-base"
                onClick={skip}
              >
                {t("study.exercise.skip")}
              </Button>
            )}
            {exerciseErrorKind === "not_found" && (
              <Button
                type="button"
                variant="ghost"
                className="h-11 text-base"
                onClick={() => void handleRestart()}
              >
                {t("study.reloadQueue")}
              </Button>
            )}
          </div>
        </div>
      )}

      {!exerciseLoading && !needsProvider && exercise && (
        <>
          <ExerciseShell exercise={exercise}>
            {exercise.kind === "cloze" && (
              <ClozeChoice
                exercise={exercise}
                selectedOptionId={selectedOptionId}
                onSelect={setSelectedOptionId}
                disabled={!!result || submitting}
              />
            )}
            {exercise.kind === "multiple_choice" && (
              <MultipleChoice
                exercise={exercise}
                selectedOptionId={selectedOptionId}
                onSelect={setSelectedOptionId}
                disabled={!!result || submitting}
              />
            )}
            {exercise.kind === "short_answer" && (
              <ShortAnswer
                value={shortAnswer}
                onChange={setShortAnswer}
                onSubmit={(answer) => void submitAnswer(answer)}
                disabled={!!result}
                isSubmitting={submitting}
              />
            )}
          </ExerciseShell>

          {exercise.kind !== "short_answer" && !result && (
            <Button
              type="button"
              className="h-12 w-full text-base"
              disabled={!canSubmitChoice}
              onClick={() =>
                selectedOptionId && void submitAnswer(selectedOptionId)
              }
            >
              {submitting
                ? t("study.exercise.checking")
                : t("study.exercise.check")}
            </Button>
          )}

          {submitError && !result && (
            <div
              role="alert"
              className="space-y-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4"
            >
              <p className="text-base text-destructive">
                {errorMessage(submitError)}
              </p>
              {(submitErrorKind === "expired" ||
                submitErrorKind === "not_found") && (
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 gap-1.5 text-base"
                  onClick={() => void loadExercise(currentItem.id, true)}
                >
                  <RefreshCw className="size-4" />
                  {t("study.exercise.newExercise")}
                </Button>
              )}
            </div>
          )}

          {result && (
            <ExerciseFeedback
              result={result}
              onNext={advance}
              nextLabel={
                hasNextItem
                  ? t("study.exercise.next")
                  : t("study.exercise.finish")
              }
            />
          )}
        </>
      )}
    </div>
  );
}
