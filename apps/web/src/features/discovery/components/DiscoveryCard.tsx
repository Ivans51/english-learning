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

  const hasMetadata = Object.keys(card.metadata).length > 0;
  const isTerminal = status !== "pending";

  return (
    <article
      className={cn(
        "space-y-3 rounded-2xl border bg-card p-4",
        isTerminal && "border-muted",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold tracking-tight">
              {card.term}
            </h3>
            <LinguisticTypeBadge type={card.type} />
          </div>
          <p className="text-base text-foreground">{card.translation}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-10 shrink-0 text-muted-foreground"
          aria-label={t("discovery.card.listenTermAria", { term: card.term })}
          disabled={speakingKey !== null}
          onClick={() => void playText(card.term, "term")}
        >
          <Volume2
            className={cn("size-4", speakingKey === "term" && "animate-pulse")}
          />
        </Button>
      </div>

      <div className="rounded-xl bg-muted/50 p-3">
        <div className="flex items-start gap-2">
          <p className="min-w-0 flex-1 text-base text-foreground">
            {card.context.sentence}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 shrink-0 text-muted-foreground"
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
        {card.context.translation && (
          <p className="mt-1 text-sm text-muted-foreground">
            {card.context.translation}
          </p>
        )}
      </div>

      {card.hint && (
        <div className="flex items-start gap-2 rounded-xl border border-dashed p-3 text-sm">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <p className="min-w-0 flex-1 text-muted-foreground">
            <span className="font-medium text-foreground">
              {t("discovery.card.hintLabel")}:
            </span>{" "}
            {card.hint}
          </p>
        </div>
      )}

      {audioError && (
        <p className="text-sm text-destructive" role="alert">
          {audioError}
        </p>
      )}

      {hasMetadata && <MetadataList metadata={card.metadata} />}

      {saveMutation.error && (
        <p className="text-sm text-destructive" role="alert">
          {t("discovery.card.saveError")}{" "}
          {(saveMutation.error as ApiError).message}
        </p>
      )}

      {status === "pending" ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Button
            type="button"
            variant="outline"
            className="h-11 text-base"
            onClick={() => onStatusChange(card.id, "known")}
          >
            <Check className="size-4" />
            {t("discovery.card.known")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-11 text-base"
            onClick={() => onStatusChange(card.id, "skipped")}
          >
            <X className="size-4" />
            {t("discovery.card.skip")}
          </Button>
          <Button
            type="button"
            variant="default"
            className="h-11 text-base"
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
      ) : (
        <div>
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
            <Badge variant="outline" className="h-7 gap-1 px-3 text-sm">
              <SkipForward className="size-4" />
              {t("discovery.card.skippedStatus")}
            </Badge>
          )}
        </div>
      )}
    </article>
  );
}
