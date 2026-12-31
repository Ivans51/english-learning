import type { DiscoveryResponseCard } from "@english-learning/shared";
import {
  BookmarkCheck,
  Check,
  Lightbulb,
  Loader2,
  Save,
  SkipForward,
  Volume2,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { HighlightedText } from "@/components/shared/HighlightedText";
import { LinguisticTypeBadge } from "@/components/shared/LinguisticTypeBadge";
import { MetadataList } from "@/components/shared/MetadataList";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSaveLearningItem } from "@/features/vault/hooks/useVault";
import { useSpeechAudio } from "@/hooks/useSpeechAudio";
import type { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  buildDiscoverySaveInput,
  type DiscoveryCardStatus,
} from "../discovery.helpers";

export function DiscoveryCard({
  card,
  status,
  onStatusChange,
}: {
  card: DiscoveryResponseCard;
  status: DiscoveryCardStatus;
  onStatusChange: (
    cardId: string,
    status: Exclude<DiscoveryCardStatus, "pending">,
  ) => void;
}) {
  const { t } = useTranslation();
  const { play: playSpeech } = useSpeechAudio();
  const saveMutation = useSaveLearningItem();
  const [speakingKey, setSpeakingKey] = useState<"term" | "context" | null>(
    null,
  );
  const [audioError, setAudioError] = useState<string | null>(null);
  const savingRef = useRef(false);

  const playText = async (text: string, key: "term" | "context") => {
    if (speakingKey) return;
    setSpeakingKey(key);
    setAudioError(null);
    try {
      await playSpeech(text, {
        onDone: () => setSpeakingKey(null),
      });
    } catch (err) {
      setSpeakingKey(null);
      setAudioError(
        (err as ApiError).message ?? t("discovery.card.audioError"),
      );
    }
  };

  const save = () => {
    if (status !== "pending" || saveMutation.isPending || savingRef.current) {
      return;
    }
    savingRef.current = true;
    saveMutation.mutate(buildDiscoverySaveInput(card), {
      onSuccess: () => {
        savingRef.current = false;
        onStatusChange(card.id, "saved");
      },
      onError: () => {
        savingRef.current = false;
      },
    });
  };

  return (
    <article className="space-y-4 rounded-2xl border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xl font-semibold tracking-tight">
              {card.term}
            </h3>
            <LinguisticTypeBadge type={card.type} />
          </div>
          <p className="text-base text-muted-foreground">{card.translation}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="-mt-1 -mr-1 size-10 shrink-0 text-muted-foreground"
          aria-label={t("discovery.card.listenTermAria", { term: card.term })}
          disabled={speakingKey !== null}
          onClick={() => void playText(card.term, "term")}
        >
          <Volume2
            className={cn("size-4", speakingKey === "term" && "animate-pulse")}
          />
        </Button>
      </div>

      <div className="border-l-2 border-primary/40 py-0.5 pl-3.5">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-base leading-relaxed text-foreground">
              <HighlightedText
                text={card.context.sentence}
                target={card.context.targetSurface}
              />
            </p>
            {card.context.translation && (
              <p className="text-sm text-muted-foreground">
                {card.context.translation}
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="-mt-1 -mr-1 size-9 shrink-0 text-muted-foreground"
            aria-label={t("discovery.card.listenContextAria", {
              term: card.term,
            })}
            disabled={speakingKey !== null}
            onClick={() => void playText(card.context.sentence, "context")}
          >
            <Volume2
              className={cn(
                "size-4",
                speakingKey === "context" && "animate-pulse",
              )}
            />
          </Button>
        </div>
      </div>

      {card.hint && (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Lightbulb
            className="mt-0.5 size-4 shrink-0 text-primary/70"
            aria-hidden
          />
          <span className="min-w-0 flex-1">
            <span className="font-medium text-foreground">
              {t("discovery.card.hintLabel")}:
            </span>{" "}
            {card.hint}
          </span>
        </p>
      )}

      {audioError && (
        <p className="text-sm text-destructive" role="alert">
          {audioError}
        </p>
      )}

      <MetadataList type={card.type} metadata={card.metadata} />

      {saveMutation.error && (
        <p className="text-sm text-destructive" role="alert">
          {t("discovery.card.saveError")}{" "}
          {(saveMutation.error as ApiError).message}
        </p>
      )}

      {status === "pending" ? (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <Button
            type="button"
            variant="ghost"
            className="h-10 gap-1.5 px-3 text-sm text-muted-foreground"
            onClick={() => onStatusChange(card.id, "skipped")}
          >
            <X className="size-4" />
            {t("discovery.card.skip")}
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-10 gap-1.5 px-3 text-sm"
              onClick={() => onStatusChange(card.id, "known")}
            >
              <Check className="size-4" />
              {t("discovery.card.known")}
            </Button>
            <Button
              type="button"
              variant="default"
              className="h-10 gap-1.5 px-4 text-sm"
              disabled={saveMutation.isPending}
              onClick={save}
            >
              {saveMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {saveMutation.isPending
                ? t("discovery.card.saving")
                : t("discovery.card.save")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="pt-1">
          {status === "saved" && (
            <Badge className="h-7 gap-1 px-3 text-sm">
              <BookmarkCheck className="size-4" />
              {t("discovery.card.saved")}
            </Badge>
          )}
          {status === "known" && (
            <Badge variant="secondary" className="h-7 px-3 text-sm">
              {t("discovery.card.knownStatus")}
            </Badge>
          )}
          {status === "skipped" && (
            <Badge
              variant="ghost"
              className="h-7 gap-1 bg-muted/60 px-3 text-sm text-muted-foreground"
            >
              <SkipForward className="size-4" />
              {t("discovery.card.skippedStatus")}
            </Badge>
          )}
        </div>
      )}
    </article>
  );
}
