import type { AnalyzerRequest } from "@english-learning/shared";
import { ArrowRightLeft, Languages, Loader2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { ProviderRequiredState } from "@/components/shared/ProviderRequiredState";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { expressionKey } from "@/features/analyzer/analyzer.helpers";
import { AnalyzerResultCard } from "@/features/analyzer/components/AnalyzerResultCard";
import { ExpressionCard } from "@/features/analyzer/components/ExpressionCard";
import { useAnalyze } from "@/features/analyzer/hooks/useAnalyze";
import { useNoActiveProvider } from "@/features/profile/hooks/useProviders";
import type { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

type Lang = "en" | "es";
type SourceChoice = "auto" | Lang;

const SOURCE_OPTIONS: SourceChoice[] = ["auto", "en", "es"];
const TARGET_OPTIONS: Lang[] = ["en", "es"];

export default function TranslatePage() {
  const { t } = useTranslation();
  const [source, setSource] = useState<SourceChoice>("auto");
  const [target, setTarget] = useState<Lang>("es");
  const [text, setText] = useState("");
  const [lastRequest, setLastRequest] = useState<AnalyzerRequest | null>(null);
  const [analysisNonce, setAnalysisNonce] = useState(0);

  const analyzeMutation = useAnalyze();
  const { noActiveProvider } = useNoActiveProvider();

  const canAnalyze = text.trim().length > 0 && !analyzeMutation.isPending;

  const runAnalyze = (request?: AnalyzerRequest) => {
    const next = request ?? {
      text: text.trim(),
      source,
      target,
    };
    if (!next.text.trim() || analyzeMutation.isPending) return;
    setLastRequest(next);
    analyzeMutation.mutate(next, {
      onSuccess: () => setAnalysisNonce((value) => value + 1),
    });
  };

  const changeTarget = (next: Lang) => {
    setTarget(next);
    if (source === next) setSource(next === "en" ? "es" : "en");
  };

  const swap = () => {
    const nextTarget = target === "es" ? "en" : "es";
    setTarget(nextTarget);
    setSource(target);
  };

  const result = analyzeMutation.isPending ? null : analyzeMutation.data;
  const isLongInput = text.length > 120;
  const error = analyzeMutation.error as ApiError | null;
  useEffect(() => {
    if (!noActiveProvider && error?.code === "NO_AI_PROVIDER") {
      analyzeMutation.reset();
    }
  }, [analyzeMutation, error, noActiveProvider]);
  const needsProvider = noActiveProvider || error?.code === "NO_AI_PROVIDER";
  const isStandardAiError =
    !error?.code ||
    error.code === "AI_FAILED" ||
    error.code === "AI_UNKNOWN" ||
    error.code === "RATE_LIMITED";

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      <div className="space-y-1">
        <h2 className="text-3xl font-bold tracking-tight">
          {t("analyzer.title")}
        </h2>
        <p className="hidden text-base text-muted-foreground md:block">
          {t("analyzer.subtitle")}
        </p>
      </div>

      {needsProvider ? (
        <ProviderRequiredState />
      ) : (
        <>
          {/* Language bar: compact selects on phones, segmented pills from sm up */}
          <div className="flex items-center gap-1 rounded-full border bg-card p-1 sm:hidden">
            <Select
              value={source}
              onValueChange={(value) => setSource(value as SourceChoice)}
            >
              <SelectTrigger
                aria-label={t("analyzer.sourceAria")}
                className="h-10 min-w-0 flex-[1.35] rounded-full border-0 bg-transparent px-3 py-2 text-sm font-medium shadow-none focus-visible:ring-2"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SOURCE_OPTIONS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {t(`analyzer.lang.${option}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-10 shrink-0 rounded-full"
              onClick={swap}
              aria-label={t("analyzer.swap")}
            >
              <ArrowRightLeft className="size-5" />
            </Button>
            <Select
              value={target}
              onValueChange={(value) => changeTarget(value as Lang)}
            >
              <SelectTrigger
                aria-label={t("analyzer.targetAria")}
                className="h-10 min-w-0 flex-1 rounded-full border-0 bg-transparent px-3 py-2 text-sm font-medium shadow-none focus-visible:ring-2"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TARGET_OPTIONS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {t(`analyzer.lang.${option}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="hidden items-center gap-1 rounded-full border bg-card p-1 sm:flex">
            <fieldset className="m-0 flex min-w-0 flex-1 items-center gap-1 border-0 p-0">
              <legend className="sr-only">{t("analyzer.sourceAria")}</legend>
              {SOURCE_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setSource(option)}
                  aria-pressed={source === option}
                  className={cn(
                    "flex-1 rounded-full px-2 py-2 text-sm font-medium whitespace-nowrap transition",
                    source === option
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {t(`analyzer.lang.${option}`)}
                </button>
              ))}
            </fieldset>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-10 shrink-0 rounded-full"
              onClick={swap}
              aria-label={t("analyzer.swap")}
            >
              <ArrowRightLeft className="size-5" />
            </Button>
            <fieldset className="m-0 flex min-w-0 flex-1 items-center gap-1 border-0 p-0">
              <legend className="sr-only">{t("analyzer.targetAria")}</legend>
              {TARGET_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => changeTarget(option)}
                  aria-pressed={target === option}
                  className={cn(
                    "flex-1 rounded-full px-2 py-2 text-sm font-medium whitespace-nowrap transition",
                    target === option
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {t(`analyzer.lang.${option}`)}
                </button>
              ))}
            </fieldset>
          </div>

          {/* Input */}
          <div className="relative overflow-hidden rounded-2xl border bg-card">
            <Textarea
              autoFocus
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                  event.preventDefault();
                  if (canAnalyze) runAnalyze();
                }
              }}
              placeholder={t("analyzer.inputPlaceholder")}
              aria-label={t("analyzer.inputAria")}
              spellCheck={false}
              lang={source === "auto" ? undefined : source}
              className={cn(
                "min-h-44 resize-none border-0 bg-transparent p-4 pr-12 leading-relaxed shadow-none focus-visible:ring-0",
                isLongInput
                  ? "text-base leading-relaxed"
                  : "text-xl leading-relaxed md:text-2xl",
              )}
              maxLength={5000}
            />
            {text && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute top-3 right-3 size-9 rounded-full text-muted-foreground hover:text-foreground"
                aria-label={t("analyzer.clear")}
                onClick={() => {
                  setText("");
                  setLastRequest(null);
                  analyzeMutation.reset();
                }}
              >
                <X className="size-5" />
              </Button>
            )}
            <div className="flex items-center justify-between border-t border-border/60 px-4 py-3">
              <span className="flex items-baseline gap-3 text-sm text-muted-foreground">
                <span className="tabular-nums">{text.length} / 5000</span>
                <span className="hidden md:inline">
                  {t("analyzer.keyboardHint")}
                </span>
              </span>
              <Button
                type="button"
                className="h-11 px-5 text-base"
                disabled={!canAnalyze}
                onClick={() => runAnalyze()}
              >
                {analyzeMutation.isPending ? (
                  <Loader2 className="size-5 animate-spin" />
                ) : (
                  <Languages className="size-5" />
                )}
                {analyzeMutation.isPending
                  ? t("analyzer.analyzing")
                  : t("analyzer.analyzeButton")}
              </Button>
            </div>
          </div>

          {error &&
            !needsProvider &&
            (isStandardAiError ? (
              <AiErrorNotice
                error={error}
                onRetry={
                  lastRequest ? () => runAnalyze(lastRequest) : undefined
                }
              />
            ) : (
              <div
                className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-base"
                role="status"
              >
                <p className="font-medium">{t("analyzer.errorTitle")}</p>
                <p className="mt-1 text-muted-foreground">{error.message}</p>
                {lastRequest && (
                  <Button
                    variant="outline"
                    className="mt-3 h-11 px-4 text-base"
                    onClick={() => runAnalyze(lastRequest)}
                  >
                    {t("common.tryAgain")}
                  </Button>
                )}
              </div>
            ))}

          {analyzeMutation.isPending && (
            <p className="text-base text-muted-foreground">
              {t("analyzer.analyzingHint")}
            </p>
          )}

          {result && (
            <div className="space-y-4">
              <AnalyzerResultCard result={result} />

              <div className="space-y-2">
                <h3 className="text-lg font-semibold tracking-tight">
                  {t("analyzer.expressionsTitle")}
                </h3>
                {result.expressions.length === 0 ? (
                  <p className="text-base text-muted-foreground">
                    {t("analyzer.noExpressions")}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {result.expressions.map((expression) => (
                      <ExpressionCard
                        key={`${analysisNonce}:${expressionKey(expression)}`}
                        expression={expression}
                        phonetic={result.phonetic}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
