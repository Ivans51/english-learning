import { useAuth } from "@clerk/react";
import type { Word, WordStatus } from "@english-learning/shared";
import {
  BookOpen,
  Check,
  Pencil,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { categoryLabel } from "@/features/categories/categoryLabels";
import { useSetStudyStatus } from "@/features/words/hooks/useSetStudyStatus";
import type { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { fetchSpeech } from "../../practice/practice.api";
import { WordExplanationBlock } from "./WordExplanationBlock";

const STATUS_OPTIONS: WordStatus[] = ["new", "learning", "mastered"];

/**
 * Bottom sheet opened by tapping a row in the compact list. It holds what the
 * row no longer shows: phonetic, translation, category and mastery, plus the
 * two thumb-sized actions (Explanation and Practice) and, for the student's
 * own words, Edit and Delete.
 */
export function WordDetailSheet({
  word,
  open,
  isExplaining = false,
  showMineBadge = false,
  explainError,
  onOpenChange,
  onExplain,
  onPractice,
  onEdit,
  onDelete,
}: {
  word: Word | null;
  open: boolean;
  isExplaining?: boolean;
  showMineBadge?: boolean;
  explainError?: string | null;
  onOpenChange: (open: boolean) => void;
  onExplain?: (wordId: string) => void;
  onPractice?: (word: Word) => void;
  onEdit?: (word: Word) => void;
  onDelete?: (word: Word) => void;
}) {
  const { t } = useTranslation();
  const { getToken } = useAuth();
  const statusMutation = useSetStudyStatus();
  const [speaking, setSpeaking] = useState(false);
  const [speakError, setSpeakError] = useState<string | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  // Set when Explanation is tapped on a word without one, so the block opens
  // by itself as soon as the freshly generated explanation arrives.
  const [explanationPending, setExplanationPending] = useState(false);

  // Each opening starts clean: no leftover explanation, audio error or state
  // from a previously opened word.
  useEffect(() => {
    if (!open) {
      setShowExplanation(false);
      setExplanationPending(false);
      setSpeakError(null);
      statusMutation.reset();
    }
  }, [open, statusMutation.reset]);

  useEffect(() => {
    if (explanationPending && word?.aiExplanation) {
      setShowExplanation(true);
      setExplanationPending(false);
    }
  }, [explanationPending, word?.aiExplanation]);

  const isOwn = word !== null && word.userId !== null;
  const mastery = word?.progress ?? null;
  const currentStatus: WordStatus = mastery?.status ?? "new";

  const openExplanation = () => {
    if (!word) return;
    if (word.aiExplanation) {
      setShowExplanation((shown) => !shown);
      return;
    }
    setExplanationPending(true);
    onExplain?.(word.id);
  };

  const speak = async () => {
    if (!word || speaking) return;
    setSpeaking(true);
    setSpeakError(null);
    try {
      const blob = await fetchSpeech(word.term, await getToken());
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => {
        setSpeaking(false);
        URL.revokeObjectURL(url);
      };
      audio.onerror = () => {
        setSpeaking(false);
        URL.revokeObjectURL(url);
      };
      await audio.play();
    } catch (err) {
      setSpeaking(false);
      setSpeakError((err as ApiError).message ?? t("words.audioError"));
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-[85vh] gap-0 overflow-y-auto rounded-t-2xl px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:mx-auto sm:max-w-lg"
      >
        <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-muted-foreground/30" />

        {word && (
          <>
            <SheetHeader className="px-0 pt-4">
              <div className="flex items-start justify-between gap-2 pr-10">
                <div className="min-w-0">
                  <SheetTitle className="truncate text-2xl">
                    {word.term}
                  </SheetTitle>
                  {(word.phonetic || word.level) && (
                    <p className="truncate text-sm text-muted-foreground">
                      {word.phonetic}
                      {word.phonetic && word.level ? " · " : ""}
                      {word.level}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-10 shrink-0 text-muted-foreground"
                  aria-label={t("words.listenAria", { term: word.term })}
                  disabled={speaking}
                  onClick={() => void speak()}
                >
                  <Volume2
                    className={cn("size-5", speaking && "animate-pulse")}
                  />
                </Button>
              </div>
              <SheetDescription className="sr-only">
                {t("words.detailsAria", { term: word.term })}
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-4 py-4">
              <p className="text-base text-foreground">
                {word.translation ?? (
                  <span className="text-muted-foreground">
                    {t("words.noTranslation")}
                  </span>
                )}
              </p>

              {(mastery && mastery.status !== "new") ||
              word.category ||
              mastery?.isFavorite ||
              (showMineBadge && isOwn) ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {mastery && mastery.status !== "new" && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
                        mastery.status === "mastered"
                          ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : "border-border bg-muted text-muted-foreground",
                      )}
                    >
                      {mastery.status === "mastered" && (
                        <Check className="size-3.5" />
                      )}
                      {mastery.status === "mastered"
                        ? t("words.mastered")
                        : t("words.learning")}
                      {mastery.masteryScore > 0
                        ? ` · ${mastery.masteryScore}%`
                        : ""}
                    </span>
                  )}
                  {word.category && (
                    <Badge variant="secondary" className="text-xs">
                      {categoryLabel(word.category)}
                    </Badge>
                  )}
                  {mastery?.isFavorite && (
                    <Badge variant="secondary" className="text-xs">
                      {t("words.favorite")}
                    </Badge>
                  )}
                  {showMineBadge && isOwn && (
                    <Badge variant="outline" className="text-xs">
                      {t("words.mine")}
                    </Badge>
                  )}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <p className="text-sm font-medium text-muted-foreground">
                  {t("words.statusLabel")}
                </p>
                <fieldset className="m-0 min-w-0 border-0 p-0">
                  <legend className="sr-only">{t("words.statusLabel")}</legend>
                  <div className="flex gap-1 rounded-lg border p-1">
                    {STATUS_OPTIONS.map((status) => {
                      const active = currentStatus === status;
                      return (
                        <button
                          key={status}
                          type="button"
                          aria-pressed={active}
                          disabled={statusMutation.isPending}
                          onClick={() =>
                            !active &&
                            statusMutation.mutate({ wordId: word.id, status })
                          }
                          className={cn(
                            "min-h-9 flex-1 rounded-md px-2 text-sm font-medium transition disabled:opacity-60",
                            active
                              ? "bg-primary text-primary-foreground"
                              : "text-muted-foreground hover:bg-accent hover:text-foreground",
                          )}
                        >
                          {t(`words.${status}`)}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
                {statusMutation.error && (
                  <p className="text-sm text-destructive">
                    {(statusMutation.error as ApiError).message ??
                      t("words.statusError")}
                  </p>
                )}
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-12 flex-1 gap-2 text-base"
                  onClick={openExplanation}
                  disabled={!word.aiExplanation && isExplaining}
                >
                  <BookOpen className="size-5" />
                  {isExplaining && !word.aiExplanation
                    ? t("words.explaining")
                    : t("words.explanation")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-12 flex-1 gap-2 text-base"
                  onClick={() => onPractice?.(word)}
                >
                  <Sparkles className="size-5" />
                  {t("words.practice")}
                </Button>
              </div>

              {explainError && !word.aiExplanation && (
                <p className="text-sm text-destructive">{explainError}</p>
              )}

              {showExplanation && word.aiExplanation && (
                <WordExplanationBlock explanation={word.aiExplanation} />
              )}

              {speakError && (
                <p className="text-sm text-destructive">{speakError}</p>
              )}

              {isOwn && (
                <div className="flex gap-2 border-t pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 flex-1 gap-2 text-base"
                    onClick={() => onEdit?.(word)}
                  >
                    <Pencil className="size-4" />
                    {t("common.edit")}
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    className="h-11 flex-1 gap-2 text-base"
                    onClick={() => onDelete?.(word)}
                  >
                    <Trash2 className="size-4" />
                    {t("common.delete")}
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
