import type { LinguisticType } from "@english-learning/shared";
import { Loader2, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { DISCOVERY_QUICK_TOPICS, DISCOVERY_TYPES } from "../discovery.helpers";

export function DiscoveryForm({
  type,
  onTypeChange,
  topic,
  onTopicChange,
  onGenerate,
  isGenerating,
  onCancel,
}: {
  type: LinguisticType;
  onTypeChange: (type: LinguisticType) => void;
  topic: string;
  onTopicChange: (topic: string) => void;
  onGenerate: () => void;
  isGenerating: boolean;
  onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const trimmedTopic = topic.trim();
  const canGenerate = trimmedTopic.length > 0 && !isGenerating;

  return (
    <form
      className="space-y-5 rounded-2xl border bg-card p-4 sm:p-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (canGenerate) onGenerate();
      }}
    >
      <div className="space-y-2">
        <label
          htmlFor="discovery-type"
          className="text-sm font-semibold text-foreground"
        >
          {t("discovery.form.typeLabel")}
        </label>
        <Select
          value={type}
          onValueChange={(value) => onTypeChange(value as LinguisticType)}
        >
          <SelectTrigger
            id="discovery-type"
            aria-label={t("discovery.form.typeAria")}
            className="h-12 w-full rounded-xl text-base"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-80">
            {DISCOVERY_TYPES.map((option) => (
              <SelectItem key={option} value={option} className="min-h-11">
                {t(`linguistic.types.${option}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-sm text-muted-foreground">
          {t(`discovery.typeDescriptions.${type}`)}
        </p>
      </div>

      <div className="space-y-2">
        <label
          htmlFor="discovery-topic"
          className="text-sm font-semibold text-foreground"
        >
          {t("discovery.form.topicLabel")}
        </label>
        <Input
          id="discovery-topic"
          value={topic}
          onChange={(event) => onTopicChange(event.target.value)}
          placeholder={t("discovery.form.topicPlaceholder")}
          aria-label={t("discovery.form.topicAria")}
          className="h-12 rounded-xl text-base"
          maxLength={80}
          autoComplete="off"
        />
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">
            {t("discovery.quickTopics.label")}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {DISCOVERY_QUICK_TOPICS.map((key) => {
              const label = t(`discovery.quickTopics.${key}`);
              const selected = trimmedTopic === label;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onTopicChange(label)}
                  className={cn(
                    "min-h-9 rounded-full px-3 text-sm font-medium transition",
                    selected
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {onCancel && (
          <Button
            type="button"
            variant="ghost"
            className="h-12 px-4 text-base"
            disabled={isGenerating}
            onClick={onCancel}
          >
            {t("discovery.form.cancel")}
          </Button>
        )}
        <Button
          type="submit"
          className="h-12 flex-1 rounded-xl px-5 text-base"
          disabled={!canGenerate}
        >
          {isGenerating ? (
            <Loader2 className="size-5 animate-spin" />
          ) : (
            <Sparkles className="size-5" />
          )}
          {isGenerating
            ? t("discovery.form.generating")
            : t("discovery.form.generate")}
        </Button>
      </div>
    </form>
  );
}
