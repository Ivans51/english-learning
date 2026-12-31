import type { LearningItem } from "@english-learning/shared";
import { Archive, Pencil, RotateCcw, Trash2, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { HighlightedText } from "@/components/shared/HighlightedText";
import { LinguisticTypeBadge } from "@/components/shared/LinguisticTypeBadge";
import { MetadataList } from "@/components/shared/MetadataList";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useSpeechAudio } from "@/hooks/useSpeechAudio";
import type { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { masteryBand, summarizeMetadata } from "../vault.helpers";
import { NextReviewLabel } from "./NextReviewLabel";

export function VaultDetailSheet({
  item,
  open,
  onOpenChange,
  onEdit,
  onArchiveToggle,
  onDelete,
  archivePending,
  archiveError,
}: {
  item: LearningItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (item: LearningItem) => void;
  onArchiveToggle: (item: LearningItem, archived: boolean) => void;
  onDelete: (item: LearningItem) => void;
  archivePending: boolean;
  archiveError?: string | null;
}) {
  const { t } = useTranslation();
  const { play: playSpeech, stop } = useSpeechAudio();
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      stop();
      setSpeakingKey(null);
      setAudioError(null);
    }
  }, [open, stop]);

  const playText = async (text: string, key: string) => {
    if (speakingKey) return;
    setSpeakingKey(key);
    setAudioError(null);
    try {
      await playSpeech(text, {
        onDone: () => setSpeakingKey(null),
      });
    } catch (err) {
      setSpeakingKey(null);
      setAudioError((err as ApiError).message ?? t("vault.audioError"));
    }
  };

  const band = item ? masteryBand(item.srs.masteryLevel) : "new";
  const archived = Boolean(item?.archivedAt);
  const metadataSummary = item
    ? summarizeMetadata(item.type, item.metadata)
    : null;
  const hasMetadata =
    metadataSummary !== null &&
    (metadataSummary.highlights.length > 0 ||
      metadataSummary.inline.length > 0 ||
      metadataSummary.extras.length > 0);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-[88vh] gap-0 overflow-y-auto rounded-t-2xl px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:mx-auto sm:max-w-lg"
      >
        <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-muted-foreground/30" />

        {item && (
          <>
            <SheetHeader className="px-0 pt-4">
              <div className="flex items-start justify-between gap-2 pr-10">
                <div className="min-w-0 space-y-1">
                  <SheetTitle className="truncate text-2xl">
                    {item.term}
                  </SheetTitle>
                  {item.phonetic && (
                    <p className="truncate font-mono text-sm text-muted-foreground">
                      {item.phonetic}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-10 shrink-0 text-muted-foreground"
                  aria-label={t("vault.listenAria", { term: item.term })}
                  disabled={speakingKey !== null}
                  onClick={() => void playText(item.term, "term")}
                >
                  <Volume2
                    className={cn(
                      "size-5",
                      speakingKey === "term" && "animate-pulse",
                    )}
                  />
                </Button>
              </div>
              <SheetDescription className="sr-only">
                {t("vault.detailsDescription", { term: item.term })}
              </SheetDescription>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <LinguisticTypeBadge type={item.type} />
                <Badge variant="secondary">{t(`vault.mastery.${band}`)}</Badge>
                {archived && (
                  <Badge variant="secondary">{t("vault.archivedBadge")}</Badge>
                )}
                <Badge variant="ghost">
                  {t(`vault.source.${item.source}`)}
                </Badge>
              </div>
            </SheetHeader>

            <div className="space-y-5 py-4">
              <p className="text-lg text-foreground">{item.translation}</p>

              {hasMetadata && (
                <section className="space-y-3 border-t border-border/60 pt-4">
                  <h3 className="text-sm font-medium text-muted-foreground">
                    {t("vault.sections.metadata")}
                  </h3>
                  <MetadataList type={item.type} metadata={item.metadata} />
                </section>
              )}

              <section className="space-y-3 border-t border-border/60 pt-4">
                <h3 className="text-sm font-medium text-muted-foreground">
                  {t("vault.contexts.title")}
                </h3>
                {item.contexts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("vault.contexts.empty")}
                  </p>
                ) : (
                  <ul className="space-y-4">
                    {item.contexts.map((context) => (
                      <li
                        key={context.id}
                        className="border-l-2 border-primary/40 py-0.5 pl-3.5"
                      >
                        <div className="flex items-start gap-2">
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-base leading-relaxed text-foreground">
                              <HighlightedText
                                text={context.sentence}
                                target={context.targetSurface}
                              />
                            </p>
                            {context.translation && (
                              <p className="text-sm text-muted-foreground">
                                {context.translation}
                              </p>
                            )}
                            <p className="text-xs text-muted-foreground">
                              {t(`vault.source.${context.source}`)}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="-mt-1 -mr-1 size-9 shrink-0 text-muted-foreground"
                            aria-label={t("vault.contexts.listenAria", {
                              term: item.term,
                            })}
                            disabled={speakingKey !== null}
                            onClick={() =>
                              void playText(context.sentence, context.id)
                            }
                          >
                            <Volume2
                              className={cn(
                                "size-4",
                                speakingKey === context.id && "animate-pulse",
                              )}
                            />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="space-y-3 border-t border-border/60 pt-4">
                <h3 className="text-sm font-medium text-muted-foreground">
                  {t("vault.srs.title")}
                </h3>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      {t("vault.srs.masteryLevel")}
                    </dt>
                    <dd className="text-sm font-medium">
                      {t("vault.srs.masteryValue", {
                        band: t(`vault.mastery.${band}`),
                        level: item.srs.masteryLevel,
                      })}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      {t("vault.srs.intervalDays")}
                    </dt>
                    <dd className="text-sm font-medium">
                      {t("vault.srs.intervalValue", {
                        count: item.srs.intervalDays,
                      })}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      {t("vault.srs.easeFactor")}
                    </dt>
                    <dd className="text-sm font-medium tabular-nums">
                      {item.srs.easeFactor.toFixed(2)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      {t("vault.srs.timesReviewed")}
                    </dt>
                    <dd className="text-sm font-medium tabular-nums">
                      {item.srs.timesReviewed}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      {t("vault.srs.lapseCount")}
                    </dt>
                    <dd className="text-sm font-medium tabular-nums">
                      {item.srs.lapseCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      {t("vault.srs.lastReviewResult")}
                    </dt>
                    <dd className="text-sm font-medium">
                      {item.srs.lastReviewResult
                        ? t(`vault.rating.${item.srs.lastReviewResult}`)
                        : t("vault.srs.none")}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-xs text-muted-foreground">
                      {t("vault.srs.nextReview")}
                    </dt>
                    <dd className="text-sm font-medium">
                      <NextReviewLabel nextReviewAt={item.srs.nextReviewAt} />
                    </dd>
                  </div>
                </dl>
              </section>

              {audioError && (
                <p className="text-sm text-destructive">{audioError}</p>
              )}
              {archiveError && (
                <p className="text-sm text-destructive" role="alert">
                  {archiveError}
                </p>
              )}

              <div className="flex flex-wrap gap-2 border-t border-border/60 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 flex-1 gap-2 text-base"
                  disabled={archivePending}
                  onClick={() => onEdit(item)}
                >
                  <Pencil className="size-4" />
                  {t("common.edit")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 flex-1 gap-2 text-base"
                  disabled={archivePending}
                  onClick={() => onArchiveToggle(item, !archived)}
                >
                  {archived ? (
                    <RotateCcw className="size-4" />
                  ) : (
                    <Archive className="size-4" />
                  )}
                  {archivePending
                    ? t("common.saving")
                    : archived
                      ? t("vault.actions.restore")
                      : t("vault.actions.archive")}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  className="h-11 flex-1 gap-2 text-base"
                  disabled={archivePending}
                  onClick={() => onDelete(item)}
                >
                  <Trash2 className="size-4" />
                  {t("common.delete")}
                </Button>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
