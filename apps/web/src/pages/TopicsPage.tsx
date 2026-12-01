import { useNavigate } from "react-router-dom";
import { TopicCard } from "@/features/topics/components/TopicCard";
import { useTopics } from "@/features/topics/hooks/useTopics";
import type { ApiError } from "@/lib/api";

export default function TopicsPage() {
  const navigate = useNavigate();
  const { data: topics = [], isLoading, error } = useTopics();

  if (error) {
    return (
      <div className="space-y-1">
        <p className="text-destructive">Could not load topics.</p>
        <p className="text-sm text-muted-foreground">
          {(error as ApiError).message}
        </p>
      </div>
    );
  }

  if (isLoading) {
    return <p>Loading topics…</p>;
  }

  if (topics.length === 0) {
    return (
      <p className="text-muted-foreground">No topics yet — check back soon.</p>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Grammar topics</h2>
        <p className="text-sm text-muted-foreground">
          Each explanation is generated once, then served from the database.
        </p>
      </div>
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
    </div>
  );
}
