import { useAuth } from "@clerk/react";
import type { Word } from "@english-learning/shared";
import { BookOpen, Check, Sparkles, Trash2, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { categoryLabel } from "@/features/categories/categoryLabels";
import type { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { fetchSpeech } from "../../practice/practice.api";

/**
 * Presentational word card: plain data and callbacks only, per the "dumb
 * screen" rule. The explanation block only appears once the server has one.
 */
export function WordCard({
  word,
  isExplaining,
  hideTranslation,
  onExplain,
  onPractice,
  onDelete,
}: {
  word: Word;
  isExplaining?: boolean;
  hideTranslation?: boolean;
  onExplain?: (wordId: string) => void;
  onPractice?: (wordId: string) => void;
  onDelete?: (wordId: string) => void;
}) {
  const { t } = useTranslation();
  const { getToken } = useAuth();
  const [speaking, setSpeaking] = useState(false);
  const [speakError, setSpeakError] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [revealed, setRevealed] = useState(false);
  // Set when the user clicks "Explicación" so the details dialog opens
  // automatically once the freshly generated explanation arrives. Words that
  // already had an explanation on load keep the dialog closed.
  const [autoOpenPending, setAutoOpenPending] = useState(false);
  const isGlobal = word.userId === null;

  useEffect(() => {
    if (autoOpenPending && word.aiExplanation) {
      setDetailsOpen(true);
      setAutoOpenPending(false);
    }
  }, [autoOpenPending, word.aiExplanation]);

  const openExplanation = () => {
    if (word.aiExplanation) {
      setDetailsOpen(true);
      return;
    }
    setAutoOpenPending(true);
    onExplain?.(word.id);
  };

  const speak = async () => {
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
      await audio.play();
    } catch (err) {
      setSpeaking(false);
      setSpeakError((err as ApiError).message ?? t("words.audioError"));
    }
  };

  const mastery = word.progress;
  const hide = hideTranslation && !revealed && !!word.translation;

  return (
    <Card className="flex h-full flex-col justify-between text-base">
      <CardHeader className="gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1">
            <CardTitle className="truncate text-xl">{word.term}</CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 text-muted-foreground"
              aria-label={t("words.listenAria", { term: word.term })}
              onClick={speak}
              disabled={speaking}
            >
              <Volume2 className={speaking ? "animate-pulse" : undefined} />
            </Button>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {mastery && mastery.status !== "new" && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-sm font-medium whitespace-nowrap",
                  mastery.status === "mastered"
                    ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
                    : "border-border bg-muted text-muted-foreground",
                )}
              >
                {mastery.status === "mastered" && <Check className="size-4" />}
                {mastery.status === "mastered"
                  ? t("words.mastered")
                  : t("words.learning")}
                {mastery.masteryScore > 0 ? ` · ${mastery.masteryScore}%` : ""}
              </span>
            )}
            {isGlobal ? (
              word.category && (
                <Badge variant="secondary" className="text-sm">
                  {categoryLabel(word.category)}
                </Badge>
              )
            ) : (
              <Badge variant="outline" className="text-sm">
                {t("words.mine")}
              </Badge>
            )}
            {!isGlobal && onDelete && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 text-muted-foreground hover:text-destructive"
                aria-label={t("words.deleteAria", { term: word.term })}
                onClick={() => onDelete(word.id)}
              >
                <Trash2 />
              </Button>
            )}
          </div>
        </div>
        {(word.phonetic || word.level) && (
          <p className="text-base text-muted-foreground">
            {word.phonetic}
            {word.phonetic && word.level ? " · " : ""}
            {word.level}
          </p>
        )}
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-4">
        <div className="space-y-2">
          {word.translation &&
            (hide ? (
              <button
                type="button"
                onClick={() => setRevealed(true)}
                aria-label={t("words.showTranslation")}
                className="min-h-11 cursor-pointer select-none text-left text-lg blur-sm transition"
              >
                {word.translation}
              </button>
            ) : (
              <p className="text-lg">{word.translation}</p>
            ))}
          {mastery?.isFavorite && (
            <Badge variant="secondary" className="text-sm">
              {t("words.favorite")}
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Button
            type="button"
            variant="outline"
            className="h-11 text-base"
            onClick={openExplanation}
            disabled={!word.aiExplanation && isExplaining}
          >
            <BookOpen />
            {isExplaining && !word.aiExplanation
              ? t("words.explaining")
              : t("words.explanation")}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 text-base"
            onClick={() => onPractice?.(word.id)}
          >
            <Sparkles />
            {t("words.practice")}
          </Button>
        </div>

        {speakError && <p className="text-sm text-destructive">{speakError}</p>}
      </CardContent>

      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto text-base sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-xl">{word.term}</DialogTitle>
          </DialogHeader>
          {word.aiExplanation && (
            <WordExplanationBlock explanation={word.aiExplanation} />
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

export function WordExplanationBlock({
  explanation,
}: {
  explanation: NonNullable<Word["aiExplanation"]>;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-5 border-t pt-5 text-base">
      <p>{explanation.definition}</p>
      <p className="text-muted-foreground italic">{explanation.partOfSpeech}</p>

      {explanation.examples.length > 0 && (
        <div className="space-y-4">
          <p className="font-medium">{t("words.examples")}</p>
          {explanation.examples.map((example, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static generated list with no stable id
            <div key={i} className="rounded-md bg-muted/50 p-3">
              <p>{example.en}</p>
              <p className="text-muted-foreground">{example.es}</p>
              {example.note && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {example.note}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {explanation.usageNotes.length > 0 && (
        <div>
          <p className="font-medium">{t("words.usage")}</p>
          <ul className="list-disc pl-5 text-muted-foreground">
            {explanation.usageNotes.map((note, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static generated list with no stable id
              <li key={i}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      {explanation.commonMistakes.length > 0 && (
        <div>
          <p className="font-medium text-destructive">
            {t("words.commonMistakes")}
          </p>
          <ul className="list-disc pl-5 text-muted-foreground">
            {explanation.commonMistakes.map((mistake, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static generated list with no stable id
              <li key={i}>{mistake}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
