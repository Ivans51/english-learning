import type { Topic } from "@english-learning/shared";
import { Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { AddTopicDialog } from "@/features/topics/components/AddTopicDialog";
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
  const [addOpen, setAddOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("mine");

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

  const setAddDialog = (open: boolean) => {
    setAddOpen(open);
    if (!open) generate.reset();
  };

  return (
    <div className="space-y-7">
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {t("topics.title")}
            </h2>
            <p className="text-base text-muted-foreground">
              {t("topics.subtitle")}
            </p>
          </div>
          <Button
            type="button"
            className="hidden h-10 shrink-0 text-base md:inline-flex"
            onClick={() => setAddDialog(true)}
          >
            <Plus />
            {t("topics.add")}
          </Button>
        </div>
        <TopicFilter
          search={query}
          onSearch={changeQuery}
          scope={scope}
          onScope={changeScope}
        />
      </div>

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
        className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 size-14 rounded-full shadow-lg md:hidden"
        aria-label={t("topics.addAria")}
        title={t("topics.add")}
        onClick={() => setAddDialog(true)}
      >
        <Plus className="size-7" />
      </Button>

      <AddTopicDialog
        open={addOpen}
        onOpenChange={setAddDialog}
        onSubmit={(input) =>
          generate.mutate(input, { onSuccess: () => setAddDialog(false) })
        }
        isSubmitting={generate.isPending}
        error={generate.error ? (generate.error as ApiError).message : null}
      />
    </div>
  );
}
