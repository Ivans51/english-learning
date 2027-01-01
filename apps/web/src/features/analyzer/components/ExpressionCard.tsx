import type { AnalyzerExpression } from "@english-learning/shared";
import { Check, Loader2, Save, Volume2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { HighlightedText } from "@/components/shared/HighlightedText";
import { LinguisticTypeBadge } from "@/components/shared/LinguisticTypeBadge";
import { MetadataList } from "@/components/shared/MetadataList";
import { Button } from "@/components/ui/button";
import { useSaveLearningItem } from "@/features/vault/hooks/useVault";
import { useSpeechAudio } from "@/hooks/useSpeechAudio";
import type { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { buildAnalyzerSaveInput } from "../analyzer.helpers";

export function ExpressionCard({
  expression,
  phonetic,
}: {
  expression: AnalyzerExpression;
  phonetic: string | null;
}) {
  const { t } = useTranslation();
  const { play: playSpeech } = useSpeechAudio();
  const saveMutation = useSaveLearningItem();
  const [saved, setSaved] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const playSentence = async () => {
    if (speaking) return;
    setSpeaking(true);
    setAudioError(null);
    try {
      await playSpeech(expression.context.sentence, {
        onDone: () => setSpeaking(false),
      });
    } catch (err) {
      setSpeaking(false);
      setAudioError((err as ApiError).message ?? t("analyzer.audioError"));
    }
  };

  const save = () => {
    if (saved || saveMutation.isPending) return;
    saveMutation.mutate(buildAnalyzerSaveInput(expression, { phonetic }), {
      onSuccess: () => setSaved(true),
    });
  };

  const saveLabel = saved
    ? t("analyzer.saved")
    : saveMutation.isPending
      ? t("analyzer.saving")
      : t("analyzer.save");

  return (
    <article className="space-y-4 rounded-2xl border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold tracking-tight">
              {expression.term}
            </h3>
            <LinguisticTypeBadge type={expression.type} />
          </div>
          <p className="text-base text-muted-foreground">
            {expression.translation}
          </p>
        </div>
        <Button
          type="button"
          variant={saved ? "secondary" : "default"}
          className="h-10 shrink-0 gap-1.5 px-3.5 text-sm"
          disabled={saved || saveMutation.isPending}
          onClick={save}
        >
          {saved ? (
            <Check className="size-4" />
          ) : saveMutation.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          {saveLabel}
        </Button>
      </div>

      {saveMutation.error && (
        <p className="text-sm text-destructive" role="alert">
          {t("analyzer.saveError")} {(saveMutation.error as ApiError).message}
        </p>
      )}

      <div className="border-l-2 border-primary/40 py-0.5 pl-3.5">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-base leading-relaxed text-foreground">
              <HighlightedText
                text={expression.context.sentence}
                target={expression.context.targetSurface}
              />
            </p>
            {expression.context.translation && (
              <p className="text-sm text-muted-foreground">
                {expression.context.translation}
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="-mt-1 -mr-1 size-9 shrink-0 text-muted-foreground"
            aria-label={t("analyzer.listenContextAria", {
              term: expression.term,
            })}
            disabled={speaking}
            onClick={() => void playSentence()}
          >
            <Volume2 className={cn("size-4", speaking && "animate-pulse")} />
          </Button>
        </div>
      </div>

      {audioError && <p className="text-sm text-destructive">{audioError}</p>}

      <MetadataList type={expression.type} metadata={expression.metadata} />
    </article>
  );
}
