import type { Topic } from "@english-learning/shared";
import { Sparkles } from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TopicCard } from "@/features/topics/components/TopicCard";
import { useGenerateTopic } from "@/features/topics/hooks/useGenerateTopic";
import { useTopics } from "@/features/topics/hooks/useTopics";
import type { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

type Scope = "all" | "official" | "mine";

const SCOPE_FILTERS: Array<{ value: Scope; labelKey: string }> = [
  { value: "all", labelKey: "topics.scope.all" },
  { value: "official", labelKey: "topics.scope.official" },
  { value: "mine", labelKey: "topics.scope.mine" },
];

export default function TopicsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: topics = [], isLoading, error } = useTopics();
  const generate = useGenerateTopic();
  const [title, setTitle] = useState("");
  const [scope, setScope] = useState<Scope>("mine");

  const trimmed = title.trim();
  const canGenerate = trimmed.length > 0 && !generate.isPending;

  const visibleTopics = useMemo(
    () =>
      topics.filter((topic: Topic) => {
        if (scope === "mine" && !topic.canDelete) return false;
        if (scope === "official" && topic.canDelete) return false;
        return true;
      }),
    [topics, scope],
  );

  const onGenerate = (event: FormEvent) => {
    event.preventDefault();
    if (!canGenerate) return;
    generate.mutate({ title: trimmed }, { onSuccess: () => setTitle("") });
  };

  return (
    <div className="space-y-7">
      <div className="space-y-5">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {t("topics.title")}
          </h2>
          <p className="text-base text-muted-foreground">
            {t("topics.subtitle")}
          </p>
        </div>
        <form
          onSubmit={onGenerate}
          className="flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t("topics.placeholder")}
            aria-label={t("topics.titleAria")}
            maxLength={120}
            className="h-12 min-w-0 flex-1 text-base"
          />
          <Button
            type="submit"
            className="h-12 w-full text-base sm:w-auto"
            disabled={!canGenerate}
            aria-busy={generate.isPending}
          >
            <Sparkles />
            {generate.isPending ? t("topics.generating") : t("topics.generate")}
          </Button>
        </form>
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center">
          <div
            role="tablist"
            aria-label={t("topics.scopeAria")}
            className="inline-flex w-full shrink-0 items-center rounded-lg border bg-muted/50 sm:w-auto"
          >
            {SCOPE_FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={scope === option.value}
                onClick={() => setScope(option.value)}
                className={cn(
                  "min-h-11 flex-1 rounded-md px-3 text-base font-medium whitespace-nowrap transition sm:flex-none",
                  scope === option.value
                    ? "bg-background text-foreground shadow-xs ring-1 ring-foreground/10"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t(option.labelKey)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {generate.error && (
        <AiErrorNotice
          error={generate.error as ApiError}
          onRetry={
            trimmed ? () => generate.mutate({ title: trimmed }) : undefined
          }
        />
      )}

      {error ? (
        <div className="space-y-1">
          <p className="text-base font-medium text-destructive">
            {t("topics.loadError")}
          </p>
          <p className="text-base text-muted-foreground">
            {(error as ApiError).message}
          </p>
        </div>
      ) : isLoading ? (
        <p className="text-base text-muted-foreground">{t("topics.loading")}</p>
      ) : topics.length === 0 ? (
        <p className="text-base text-muted-foreground">{t("topics.empty")}</p>
      ) : visibleTopics.length === 0 ? (
        <p className="text-base text-muted-foreground">
          {t("topics.noMatches")}
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-5">
          {visibleTopics.map((topic: Topic) => (
            <li key={topic.id} className="h-full">
              <TopicCard
                topic={topic}
                onOpen={(slug) => navigate(`/topics/${slug}`)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
