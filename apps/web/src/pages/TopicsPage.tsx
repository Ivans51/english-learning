import { Sparkles } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TopicCard } from "@/features/topics/components/TopicCard";
import { useGenerateTopic } from "@/features/topics/hooks/useGenerateTopic";
import { useTopics } from "@/features/topics/hooks/useTopics";
import type { ApiError } from "@/lib/api";

export default function TopicsPage() {
  const navigate = useNavigate();
  const { data: topics = [], isLoading, error } = useTopics();
  const generate = useGenerateTopic();
  const [title, setTitle] = useState("");

  const trimmed = title.trim();
  const canGenerate = trimmed.length > 0 && !generate.isPending;

  const onGenerate = (event: FormEvent) => {
    event.preventDefault();
    if (!canGenerate) return;
    generate.mutate({ title: trimmed }, { onSuccess: () => setTitle("") });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Grammar topics</h2>
          <p className="text-sm text-muted-foreground">
            Each explanation is generated once, then served from the database.
          </p>
        </div>
        <form
          onSubmit={onGenerate}
          className="flex flex-wrap items-center gap-2"
        >
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Reported Speech"
            aria-label="Topic title"
            maxLength={120}
            className="w-56"
          />
          <Button
            type="submit"
            disabled={!canGenerate}
            aria-busy={generate.isPending}
          >
            <Sparkles />
            {generate.isPending ? "Generating…" : "Generate"}
          </Button>
        </form>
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
          <p className="text-destructive">Could not load topics.</p>
          <p className="text-sm text-muted-foreground">
            {(error as ApiError).message}
          </p>
        </div>
      ) : isLoading ? (
        <p>Loading topics…</p>
      ) : topics.length === 0 ? (
        <p className="text-muted-foreground">
          No topics yet — type a title above and generate the first one.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {topics.map((topic) => (
            <li key={topic.id}>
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
