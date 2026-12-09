import type { Topic } from "@english-learning/shared";
import { Plus, Sparkles } from "lucide-react";
import { type FormEvent, useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TopicCard } from "@/features/topics/components/TopicCard";
import {
  type Scope,
  TopicFilter,
} from "@/features/topics/components/TopicFilter";
import { useGenerateTopic } from "@/features/topics/hooks/useGenerateTopic";
import { useTopics } from "@/features/topics/hooks/useTopics";
import type { ApiError } from "@/lib/api";

export default function TopicsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: topics = [], isLoading, error } = useTopics();
  const generate = useGenerateTopic();
  const [title, setTitle] = useState("");
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("mine");
  const titleInput = useRef<HTMLInputElement>(null);

  const trimmed = title.trim();
  const canGenerate = trimmed.length > 0 && !generate.isPending;

  // TopicFilter's debounce effect depends on onSearch, so these must be stable.
  const changeQuery = useCallback((value: string) => setQuery(value), []);
  const changeScope = useCallback((value: Scope) => setScope(value), []);

  const visibleTopics = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return topics.filter((topic: Topic) => {
      if (scope === "mine" && !topic.canDelete) return false;
      if (scope === "official" && topic.canDelete) return false;
      if (needle && !topic.title.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [topics, scope, query]);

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
            ref={titleInput}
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
        <TopicFilter
          search={query}
          onSearch={changeQuery}
          scope={scope}
          onScope={changeScope}
        />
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
        <ul className="flex flex-col gap-4">
          {visibleTopics.map((topic: Topic) => (
            <li key={topic.id}>
              <TopicCard
                topic={topic}
                onOpen={(slug) => navigate(`/topics/${slug}`)}
              />
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        className="fixed right-4 bottom-4 z-40 size-14 rounded-full shadow-lg"
        aria-label={t("topics.addAria")}
        title={t("topics.add")}
        onClick={() => {
          titleInput.current?.focus();
          titleInput.current?.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
        }}
      >
        <Plus className="size-7" />
      </Button>
    </div>
  );
}
