import { useAuth } from "@clerk/react";
import type {
  DiscoveryRequest,
  DiscoveryResponseCard,
  LinguisticType,
} from "@english-learning/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { ProviderRequiredState } from "@/components/shared/ProviderRequiredState";
import { Button } from "@/components/ui/button";
import { DiscoveryCard } from "@/features/discovery/components/DiscoveryCard";
import { DiscoveryForm } from "@/features/discovery/components/DiscoveryForm";
import { DiscoverySummary } from "@/features/discovery/components/DiscoverySummary";
import { generateDiscoveryCards } from "@/features/discovery/discovery.api";
import {
  type DiscoveryCardStatus,
  type DiscoveryCardStatuses,
  initialDiscoveryStatuses,
  summarizeDiscovery,
  triageDiscoveryCard,
} from "@/features/discovery/discovery.helpers";
import { useNoActiveProvider } from "@/features/profile/hooks/useProviders";
import type { ApiError } from "@/lib/api";

const STANDARD_AI_ERROR_CODES = new Set([
  "AI_FAILED",
  "AI_UNKNOWN",
  "NO_AI_PROVIDER",
  "RATE_LIMITED",
]);

export default function DiscoverPage() {
  const { t } = useTranslation();
  const { getToken } = useAuth();
  const { noActiveProvider } = useNoActiveProvider();

  const [type, setType] = useState<LinguisticType>("VOCAB");
  const [topic, setTopic] = useState("");
  const [cards, setCards] = useState<DiscoveryResponseCard[]>([]);
  const [statuses, setStatuses] = useState<DiscoveryCardStatuses>({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [lastRequest, setLastRequest] = useState<DiscoveryRequest | null>(null);

  const summary = summarizeDiscovery(cards, statuses);
  const trimmedTopic = topic.trim();
  const canGenerateMore = trimmedTopic.length > 0 && !isGenerating;

  const runGenerate = async (request: DiscoveryRequest) => {
    if (isGenerating) return;
    const normalized: DiscoveryRequest = {
      type: request.type,
      topic: request.topic.trim(),
    };
    if (!normalized.topic) return;
    setIsGenerating(true);
    setError(null);
    setLastRequest(normalized);
    try {
      const response = await generateDiscoveryCards(
        normalized,
        await getToken(),
      );
      setCards(response.cards);
      setStatuses(initialDiscoveryStatuses(response.cards));
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setIsGenerating(false);
    }
  };

  const generateFromForm = () => {
    void runGenerate({ type, topic });
  };

  const changeStatus = (
    cardId: string,
    status: Exclude<DiscoveryCardStatus, "pending">,
  ) => {
    setStatuses((current) => triageDiscoveryCard(current, cardId, status));
  };

  const needsProvider = noActiveProvider || error?.code === "NO_AI_PROVIDER";
  const isStandardAiError =
    !error?.code || STANDARD_AI_ERROR_CODES.has(error.code);

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      <div className="space-y-1">
        <h2 className="text-3xl font-bold tracking-tight">
          {t("discovery.title")}
        </h2>
        <p className="text-base text-muted-foreground">
          {t("discovery.subtitle")}
        </p>
      </div>

      {needsProvider ? (
        <ProviderRequiredState />
      ) : (
        <DiscoveryForm
          type={type}
          onTypeChange={setType}
          topic={topic}
          onTopicChange={setTopic}
          onGenerate={generateFromForm}
          isGenerating={isGenerating}
        />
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
            onRetry={
              lastRequest && !isGenerating
                ? () => void runGenerate(lastRequest)
                : undefined
            }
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
                onClick={() => void runGenerate(lastRequest)}
              >
                {t("common.tryAgain")}
              </Button>
            )}
          </div>
        ))}

      {cards.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-lg font-semibold tracking-tight">
            {t("discovery.deck.title")}
          </h3>
          <div className="space-y-3">
            {cards.map((card) => (
              <DiscoveryCard
                key={card.id}
                card={card}
                status={statuses[card.id] ?? "pending"}
                onStatusChange={changeStatus}
              />
            ))}
          </div>
        </section>
      )}

      {summary.isComplete && (
        <DiscoverySummary
          summary={summary}
          onGenerateMore={generateFromForm}
          canGenerateMore={canGenerateMore}
          isGenerating={isGenerating}
        />
      )}
    </div>
  );
}
