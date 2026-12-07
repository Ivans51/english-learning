import { useAuth } from "@clerk/react";
import type { Word } from "@english-learning/shared";
import {
  BookOpen,
  Check,
  Eye,
  MoreVertical,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { categoryLabel } from "@/features/categories/categoryLabels";
import type { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { fetchSpeech } from "../../practice/practice.api";

/**
 * Presentational word card: plain data and callbacks only, per the "dumb
 * screen" rule. The explanation block only appears once the server has one.
 *
 * Mobile-first layout: a compact list row (term + audio + actions menu), an
 * optional phonetic line and a tap-to-reveal translation. Nothing forces a
 * minimum height, so words without phonetic or translation stay short.
 */
export function WordCard({
  word,
  isExplaining,
  hideTranslation,
  showMineBadge = false,
  onExplain,
  onPractice,
  onDelete,
}: {
  word: Word;
  isExplaining?: boolean;
  hideTranslation?: boolean;
  showMineBadge?: boolean;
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

  // Turning "hide translation" back on hides every card again.
  useEffect(() => {
    if (hideTranslation) setRevealed(false);
  }, [hideTranslation]);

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
  const hasMeta =
    (mastery && mastery.status !== "new") ||
    (isGlobal ? word.category : showMineBadge);

  return (
    <Card size="sm" className="text-base">
      <CardHeader className="gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <CardTitle className="truncate text-lg leading-tight">
              {word.term}
            </CardTitle>
            {(word.phonetic || word.level) && (
              <p className="truncate text-sm text-muted-foreground">
                {word.phonetic}
                {word.phonetic && word.level ? " · " : ""}
                {word.level}
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-10 text-muted-foreground"
              aria-label={t("words.listenAria", { term: word.term })}
              onClick={speak}
              disabled={speaking}
            >
              <Volume2 className={cn("size-5", speaking && "animate-pulse")} />
            </Button>

            {!isGlobal && onDelete && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-10 text-muted-foreground"
                    aria-label={t("words.moreActions", { term: word.term })}
                  >
                    <MoreVertical className="size-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem
                    onSelect={openExplanation}
                    disabled={!word.aiExplanation && isExplaining}
                  >
                    <BookOpen />
                    {t("words.explanation")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => onDelete(word.id)}
                  >
                    <Trash2 />
                    {t("common.delete")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        {hasMeta && (
          <div className="flex flex-wrap items-center gap-1.5">
            {mastery && mastery.status !== "new" && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
                  mastery.status === "mastered"
                    ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
                    : "border-border bg-muted text-muted-foreground",
                )}
              >
                {mastery.status === "mastered" && (
                  <Check className="size-3.5" />
                )}
                {mastery.status === "mastered"
                  ? t("words.mastered")
                  : t("words.learning")}
                {mastery.masteryScore > 0 ? ` · ${mastery.masteryScore}%` : ""}
              </span>
            )}
            {isGlobal
              ? word.category && (
                  <Badge variant="secondary" className="text-xs">
                    {categoryLabel(word.category)}
                  </Badge>
                )
              : showMineBadge && (
                  <Badge variant="outline" className="text-xs">
                    {t("words.mine")}
                  </Badge>
                )}
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-2.5">
        {word.translation &&
          (hide ? (
            <button
              type="button"
              onClick={() => setRevealed(true)}
              aria-label={t("words.showTranslation")}
              className="relative flex min-h-10 w-full items-center overflow-hidden rounded-md bg-muted/50 px-3 py-2 text-left"
            >
              <span className="line-clamp-1 select-none text-base blur-[5px]">
                {word.translation}
              </span>
              <span className="absolute inset-0 flex items-center justify-center gap-1.5 bg-background/40 text-sm font-medium text-foreground">
                <Eye className="size-4" />
                {t("words.tapToReveal")}
              </span>
            </button>
          ) : (
            <p className="text-base text-muted-foreground">
              {word.translation}
            </p>
          ))}

        {mastery?.isFavorite && (
          <Badge variant="secondary" className="text-xs">
            {t("words.favorite")}
          </Badge>
        )}

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-9 flex-1 gap-1.5 px-2 text-sm"
            onClick={openExplanation}
            disabled={!word.aiExplanation && isExplaining}
          >
            <BookOpen className="size-4" />
            {isExplaining && !word.aiExplanation
              ? t("words.explaining")
              : t("words.explanation")}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-9 flex-1 gap-1.5 px-2 text-sm"
            onClick={() => onPractice?.(word.id)}
          >
            <Sparkles className="size-4" />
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
