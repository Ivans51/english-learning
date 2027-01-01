import { useAuth } from "@clerk/react";
import type {
  DiscoveryRequest,
  DiscoveryResponseCard,
  LinguisticType,
} from "@english-learning/shared";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { ProviderRequiredState } from "@/components/shared/ProviderRequiredState";
import { Button } from "@/components/ui/button";
import { DiscoveryCard } from "@/features/discovery/components/DiscoveryCard";
import { DiscoveryForm } from "@/features/discovery/components/DiscoveryForm";
import { DiscoverySummary } from "@/features/discovery/components/DiscoverySummary";
import { generateDiscoveryCards } from "@/features/discovery/discovery.api";
import {
  clearSeenTerms,
  type DiscoveryCardStatus,
  type DiscoveryCardStatuses,
  initialDiscoveryStatuses,
  nextPendingCardIndex,
  readSeenTerms,
  rememberSeenTerms,
  summarizeDiscovery,
  triageDiscoveryCard,
} from "@/features/discovery/discovery.helpers";
import { useNoActiveProvider } from "@/features/profile/hooks/useProviders";
import type { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

const STANDARD_AI_ERROR_CODES = new Set([
  "AI_FAILED",
  "AI_UNKNOWN",
  "NO_AI_PROVIDER",
  "RATE_LIMITED",
]);

export default function DiscoverPage() {
  const { t } = useTranslation();
  const { getToken, userId } = useAuth();
  const { noActiveProvider } = useNoActiveProvider();

  const [type, setType] = useState<LinguisticType>("VOCAB");
  const [topic, setTopic] = useState("");
  const [cards, setCards] = useState<DiscoveryResponseCard[]>([]);
  const [statuses, setStatuses] = useState<DiscoveryCardStatuses>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [formExpanded, setFormExpanded] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [lastRequest, setLastRequest] = useState<DiscoveryRequest | null>(null);
  const [seenTerms, setSeenTerms] = useState<string[]>([]);

  useEffect(() => {
    setSeenTerms(readSeenTerms(userId, type));
  }, [userId, type]);

  useEffect(() => {
    if (!noActiveProvider && error?.code === "NO_AI_PROVIDER") {
      setError(null);
    }
  }, [error, noActiveProvider]);

  const summary = summarizeDiscovery(cards, statuses);
  const trimmedTopic = topic.trim();
  const regenerateRequest = lastRequest ?? { type, topic: trimmedTopic };
  const canRegenerate =
    !isGenerating && regenerateRequest.topic.trim().length > 0;
  const showForm = cards.length === 0 || formExpanded;
  const currentCard = cards[currentIndex] ?? cards[0];

  const runGenerate = async (request: DiscoveryRequest) => {
    if (isGenerating) return;
    const trimmed = request.topic.trim();
    if (!trimmed) return;
    const normalized: DiscoveryRequest = {
      type: request.type,
      topic: trimmed,
      excludeTerms: readSeenTerms(userId, request.type),
    };
    setIsGenerating(true);
    setError(null);
    setLastRequest({ type: request.type, topic: trimmed });
    try {
      const response = await generateDiscoveryCards(
        normalized,
        await getToken(),
      );
      const updatedSeen = rememberSeenTerms(
        userId,
        request.type,
        response.cards.map((card) => card.term),
      );
      if (request.type === type) setSeenTerms(updatedSeen);
      setCards(response.cards);
      setStatuses(initialDiscoveryStatuses(response.cards));
      setCurrentIndex(0);
      setFormExpanded(false);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setIsGenerating(false);
    }
  };

  const resetSeen = () => {
    clearSeenTerms(userId, type);
    setSeenTerms([]);
  };

  const generateFromForm = () => {
    void runGenerate({ type, topic });
  };

  const regenerate = () => {
    void runGenerate(regenerateRequest);
  };

  const changeStatus = (
    cardId: string,
    status: Exclude<DiscoveryCardStatus, "pending">,
  ) => {
    const nextStatuses = triageDiscoveryCard(statuses, cardId, status);
    if (nextStatuses === statuses) return;
    setStatuses(nextStatuses);
    const cardIndex = cards.findIndex((card) => card.id === cardId);
    const nextIndex = nextPendingCardIndex(cards, nextStatuses, cardIndex);
    if (nextIndex !== null) setCurrentIndex(nextIndex);
  };

  const needsProvider = noActiveProvider || error?.code === "NO_AI_PROVIDER";
  const isStandardAiError =
    !error?.code || STANDARD_AI_ERROR_CODES.has(error.code);

  return (
    <div className="space-y-4 pb-24 md:space-y-5 md:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <h2 className="text-3xl font-bold tracking-tight">
            {t("discovery.title")}
          </h2>
          <p className="text-base text-muted-foreground">
            {t("discovery.subtitle")}
          </p>
        </div>
        {seenTerms.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 px-2.5 text-xs text-muted-foreground"
            onClick={resetSeen}
          >
            <RotateCcw className="size-3.5" />
            {t("discovery.seen.reset")}
          </Button>
        )}
      </div>

      {needsProvider ? (
        <ProviderRequiredState />
      ) : showForm ? (
        <DiscoveryForm
          type={type}
          onTypeChange={setType}
          topic={topic}
          onTopicChange={setTopic}
          onGenerate={generateFromForm}
          isGenerating={isGenerating}
          onCancel={cards.length > 0 ? () => setFormExpanded(false) : undefined}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-2.5">
          <p className="min-w-0 truncate text-sm">
            <span className="font-medium text-foreground">
              {t(`linguistic.types.${regenerateRequest.type}`)}
            </span>
            <span className="mx-1.5 text-muted-foreground">·</span>
            <span className="text-muted-foreground">
              {regenerateRequest.topic}
            </span>
          </p>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              className="h-9 gap-1.5 px-2.5 text-sm text-muted-foreground"
              disabled={isGenerating}
              onClick={() => setFormExpanded(true)}
            >
              <Pencil className="size-3.5" />
              {t("discovery.form.change")}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-9 gap-1.5 px-3 text-sm"
              disabled={!canRegenerate}
              onClick={regenerate}
            >
              {isGenerating ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <RefreshCw className="size-3.5" />
              )}
              {isGenerating
                ? t("discovery.summary.generating")
                : t("discovery.form.regenerate")}
            </Button>
          </div>
        </div>
      )}

      {isGenerating && (
        <p className="text-base text-muted-foreground">
          {t("discovery.form.generatingHint")}
        </p>
      )}

      {error &&
        !needsProvider &&
        (isStandardAiError ? (
          <AiErrorNotice
            error={error}
            onRetry={lastRequest && !isGenerating ? regenerate : undefined}
          />
        ) : (
          <div
            className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-base"
            role="status"
          >
            <p className="font-medium">{t("discovery.errorTitle")}</p>
            <p className="mt-1 text-muted-foreground">{error.message}</p>
            {lastRequest && (
              <Button
                variant="outline"
                className="mt-3 h-11 px-4 text-base"
                disabled={isGenerating}
                onClick={regenerate}
              >
                {t("common.tryAgain")}
              </Button>
            )}
          </div>
        ))}

      {cards.length > 0 && currentCard && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <p
                className="text-sm font-medium text-muted-foreground"
                aria-live="polite"
              >
                {t("discovery.deck.cardOf", {
                  current: currentIndex + 1,
                  total: cards.length,
                })}
              </p>
              <div className="hidden items-center gap-1.5 sm:flex" aria-hidden>
                {cards.map((card, index) => {
                  const cardStatus = statuses[card.id] ?? "pending";
                  return (
                    <span
                      key={card.id}
                      className={cn(
                        "size-2 rounded-full transition-colors",
                        cardStatus === "saved"
                          ? "bg-primary"
                          : cardStatus === "known"
                            ? "bg-primary/40"
                            : cardStatus === "skipped"
                              ? "bg-muted-foreground/40"
                              : "bg-border",
                        index === currentIndex &&
                          "ring-2 ring-primary/30 ring-offset-2 ring-offset-background",
                      )}
                    />
                  );
                })}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9 text-muted-foreground"
                aria-label={t("discovery.deck.previous")}
                disabled={currentIndex <= 0}
                onClick={() =>
                  setCurrentIndex((value) => Math.max(0, value - 1))
                }
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9 text-muted-foreground"
                aria-label={t("discovery.deck.next")}
                disabled={currentIndex >= cards.length - 1}
                onClick={() =>
                  setCurrentIndex((value) =>
                    Math.min(cards.length - 1, value + 1),
                  )
                }
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>

          <DiscoveryCard
            key={currentCard.id}
            card={currentCard}
            status={statuses[currentCard.id] ?? "pending"}
            onStatusChange={changeStatus}
          />
        </section>
      )}

      {summary.isComplete && (
        <DiscoverySummary
          summary={summary}
          onGenerateMore={regenerate}
          canGenerateMore={canRegenerate}
          isGenerating={isGenerating}
        />
      )}
    </div>
  );
}
