import { useNavigate, useParams } from "react-router-dom";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TopicExplanation } from "@/features/topics/components/TopicExplanation";
import { useTopic } from "@/features/topics/hooks/useTopic";
import type { ApiError } from "@/lib/api";

export default function TopicDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { data: topic, isLoading, isFetching, error, refetch } = useTopic(slug);

  const back = (
    <Button variant="ghost" onClick={() => navigate("/topics")}>
      ← All topics
    </Button>
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        {back}
        <p>Loading topic…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        {back}
        <AiErrorNotice
          error={error as ApiError}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  if (!topic) {
    return (
      <div className="space-y-4">
        {back}
        <p className="text-muted-foreground">Topic not found.</p>
      </div>
    );
  }

  return (
    <article className="space-y-4">
      {back}
      <div className="flex flex-row items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">{topic.title}</h2>
        <Badge variant="secondary">{topic.level}</Badge>
      </div>

      {topic.contentAi ? (
        <TopicExplanation content={topic.contentAi} />
      ) : (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Explanation</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {isFetching
                ? "Generating the explanation for the first time — this can take a few seconds."
                : "No explanation yet."}
            </p>
          </CardContent>
        </Card>
      )}
    </article>
  );
}
