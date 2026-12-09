import { useAuth } from "@clerk/react";
import type { Word } from "@english-learning/shared";
import { CheckCircle2, ChevronRight, Volume2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import type { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { fetchSpeech } from "../../practice/practice.api";

/**
 * Compact dictionary-style rows: the term (with a tick once mastered), an
 * optional translation line, a listen button and a chevron. Tapping a row
 * opens that word's detail sheet; the listen button only plays audio.
 *
 * Nothing here forces a minimum two-line height, so a word without a
 * translation stays on a single clean row.
 */
export function WordList({
  words,
  hideTranslation,
  showMineBadge = false,
  onSelect,
}: {
  words: Word[];
  hideTranslation: boolean;
  showMineBadge?: boolean;
  onSelect: (word: Word) => void;
}) {
  const { t } = useTranslation();
  const { getToken } = useAuth();
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);

  const playAudio = async (word: Word) => {
    if (speakingId) return;
    setSpeakingId(word.id);
    setAudioError(null);
    try {
      const blob = await fetchSpeech(word.term, await getToken());
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => {
        setSpeakingId(null);
        URL.revokeObjectURL(url);
      };
      audio.onerror = () => {
        setSpeakingId(null);
        URL.revokeObjectURL(url);
      };
      await audio.play();
    } catch (err) {
      setSpeakingId(null);
      setAudioError((err as ApiError).message ?? t("words.audioError"));
    }
  };

  return (
    <div className="space-y-2">
      <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
        {words.map((word) => (
          <div key={word.id} className="flex items-center gap-1 px-2">
            <button
              type="button"
              onClick={() => onSelect(word)}
              aria-label={t("words.detailsAria", { term: word.term })}
              className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-2 px-2 py-3 text-left outline-none hover:bg-accent/40 focus-visible:bg-accent/60 active:bg-accent/50"
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate font-medium text-foreground">
                    {word.term}
                  </span>
                  {word.progress?.status === "mastered" && (
                    <CheckCircle2
                      className="size-3.5 shrink-0 text-emerald-500"
                      aria-hidden="true"
                    />
                  )}
                  {showMineBadge && word.userId !== null && (
                    <Badge
                      variant="outline"
                      className="shrink-0 text-[0.65rem]"
                    >
                      {t("words.mine")}
                    </Badge>
                  )}
                </span>
                {!hideTranslation && word.translation && (
                  <span className="block truncate text-sm text-muted-foreground">
                    {word.translation}
                  </span>
                )}
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" />
            </button>

            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                void playAudio(word);
              }}
              disabled={speakingId !== null}
              className="rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-60"
              aria-label={t("words.listenAria", { term: word.term })}
            >
              <Volume2
                className={cn(
                  "size-4",
                  speakingId === word.id && "animate-pulse",
                )}
              />
            </button>
          </div>
        ))}
      </div>

      {audioError && <p className="text-sm text-destructive">{audioError}</p>}
    </div>
  );
}
