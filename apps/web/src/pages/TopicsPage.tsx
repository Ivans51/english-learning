import type { Level, Topic } from "@english-learning/shared";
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

const LEVEL_FILTERS: Array<Level | "all"> = ["all", "A1", "A2", "B1", "B2"];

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
  const [level, setLevel] = useState<Level | "all">("all");
  const [scope, setScope] = useState<Scope>("all");

  const trimmed = title.trim();
  const canGenerate = trimmed.length > 0 && !generate.isPending;

  const visibleTopics = useMemo(
    () =>
      topics.filter((topic: Topic) => {
        if (level !== "all" && topic.level !== level) return false;
        if (scope === "mine" && !topic.canDelete) return false;
        if (scope === "official" && topic.canDelete) return false;
        return true;
      }),
    [topics, level, scope],
  );

  const onGenerate = (event: FormEvent) => {
    event.preventDefault();
    if (!canGenerate) return;
    generate.mutate({ title: trimmed }, { onSuccess: () => setTitle("") });
  };

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">{t("topics.title")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("topics.subtitle")}
          </p>
        </div>
        <form onSubmit={onGenerate} className="flex items-center gap-2">
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t("topics.placeholder")}
            aria-label={t("topics.titleAria")}
            maxLength={120}
            className="min-w-0 flex-1"
          />
          <Button
            type="submit"
            disabled={!canGenerate}
            aria-busy={generate.isPending}
          >
            <Sparkles />
            {generate.isPending ? t("topics.generating") : t("topics.generate")}
          </Button>
        </form>
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label={t("topics.filterAria")}
            className="flex flex-wrap items-center gap-2"
          >
            {LEVEL_FILTERS.map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={level === option}
                onClick={() => setLevel(option)}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-sm font-medium whitespace-nowrap transition",
                  level === option
                    ? "bg-background text-foreground shadow-xs ring-1 ring-foreground/10"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {option === "all" ? t("topics.allLevels") : option}
              </button>
            ))}
          </div>
          <div
            role="tablist"
            aria-label={t("topics.scopeAria")}
            className="inline-flex shrink-0 items-center rounded-lg border bg-muted/50 p-0.5"
          >
            {SCOPE_FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={scope === option.value}
                onClick={() => setScope(option.value)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-sm font-medium whitespace-nowrap transition",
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
          <p className="text-destructive">{t("topics.loadError")}</p>
          <p className="text-sm text-muted-foreground">
            {(error as ApiError).message}
          </p>
        </div>
      ) : isLoading ? (
        <p>{t("topics.loading")}</p>
      ) : topics.length === 0 ? (
        <p className="text-muted-foreground">{t("topics.empty")}</p>
      ) : visibleTopics.length === 0 ? (
        <p className="text-muted-foreground">{t("topics.noMatches")}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
