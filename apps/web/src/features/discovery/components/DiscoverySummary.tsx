import { Loader2, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { DiscoverySummary as DiscoverySummaryData } from "../discovery.helpers";

export function DiscoverySummary({
  summary,
  onGenerateMore,
  canGenerateMore,
  isGenerating,
}: {
  summary: DiscoverySummaryData;
  onGenerateMore: () => void;
  canGenerateMore: boolean;
  isGenerating: boolean;
}) {
  const { t } = useTranslation();

  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4">
      <div className="space-y-1">
        <h3 className="text-lg font-semibold tracking-tight">
          {t("discovery.summary.title")}
        </h3>
        <p className="text-sm text-muted-foreground">
          {t("discovery.summary.subtitle")}
        </p>
      </div>
      <dl className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-muted/50 p-3 text-center">
          <dt className="text-xs font-medium text-muted-foreground">
            {t("discovery.summary.saved")}
          </dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums">
            {summary.saved}
          </dd>
        </div>
        <div className="rounded-xl bg-muted/50 p-3 text-center">
          <dt className="text-xs font-medium text-muted-foreground">
            {t("discovery.summary.known")}
          </dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums">
            {summary.known}
          </dd>
        </div>
        <div className="rounded-xl bg-muted/50 p-3 text-center">
          <dt className="text-xs font-medium text-muted-foreground">
            {t("discovery.summary.skipped")}
          </dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums">
            {summary.skipped}
          </dd>
        </div>
      </dl>
      <Button
        type="button"
        className="h-11 w-full text-base"
        disabled={!canGenerateMore || isGenerating}
        onClick={onGenerateMore}
      >
        {isGenerating ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <RefreshCw className="size-4" />
        )}
        {isGenerating
          ? t("discovery.summary.generating")
          : t("discovery.summary.generateMore")}
      </Button>
    </section>
  );
}
