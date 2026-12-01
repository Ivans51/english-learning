import type { Topic } from "@english-learning/shared";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** List card: titles and level only — the explanation is fetched on open. */
export function TopicCard({
  topic,
  onOpen,
}: {
  topic: Topic;
  onOpen: (slug: string) => void;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">{topic.title}</CardTitle>
        <Badge variant="secondary">{topic.level}</Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        {topic.summary && (
          <p className="text-sm text-muted-foreground">{topic.summary}</p>
        )}
        <p className="text-xs text-muted-foreground">
          {topic.contentAi
            ? "Explanation ready"
            : "Explanation generated the first time you open it"}
        </p>
        <button
          type="button"
          onClick={() => onOpen(topic.slug)}
          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Open topic →
        </button>
      </CardContent>
    </Card>
  );
}
