import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TopicExplanation } from "@/features/topics/components/TopicExplanation";
import { useTopic } from "@/features/topics/hooks/useTopic";
import type { ApiError } from "@/lib/api";

export default function TopicDetailPage() {
  const { t } = useTranslation();
  const { slug } = useParams();
  const navigate = useNavigate();
  const { data: topic, isLoading, isFetching, error, refetch } = useTopic(slug);

  const back = (
    <Button
      variant="ghost"
      className="h-11 px-3 text-base"
      onClick={() => navigate("/topics")}
    >
      {t("topicDetail.allTopics")}
    </Button>
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        {back}
        <p className="text-base text-muted-foreground">
          {t("topicDetail.loading")}
        </p>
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
        <p className="text-base text-muted-foreground">
          {t("topicDetail.notFound")}
        </p>
      </div>
    );
  }

  return (
    <article className="space-y-7">
      {back}
      <div className="flex flex-row items-center justify-between gap-2">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {topic.title}
        </h2>
      </div>

      {topic.contentAi ? (
        <TopicExplanation content={topic.contentAi} />
      ) : (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">
              {t("topicDetail.explanation")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-base text-muted-foreground">
              {isFetching
                ? t("topicDetail.generating")
                : t("topicDetail.noExplanation")}
            </p>
          </CardContent>
        </Card>
      )}
    </article>
  );
}
