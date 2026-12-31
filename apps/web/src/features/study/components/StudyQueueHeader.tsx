import type { StudyQueueResponse } from "@english-learning/shared";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { studyQueueProgress } from "../study.helpers";

export function StudyQueueHeader({
  queue,
}: {
  queue: Pick<
    StudyQueueResponse,
    "reviewedToday" | "dailyLimit" | "remainingToday" | "dueCount"
  >;
}) {
  const { t } = useTranslation();
  const progress = studyQueueProgress(queue);

  return (
    <header className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-3xl font-bold tracking-tight">
            {t("study.title")}
          </h2>
          <p className="text-base text-muted-foreground">
            {t("study.subtitle")}
          </p>
        </div>
        <Badge variant="secondary">
          {t("study.progress.due", { count: progress.dueCount })}
        </Badge>
      </div>

      <div className="space-y-1.5 rounded-xl bg-muted/40 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-medium">
            {t("study.progress.reviewedToday", {
              reviewed: progress.reviewedToday,
              limit: progress.dailyLimit,
            })}
          </span>
          <span className="text-muted-foreground">
            {t("study.progress.remaining", {
              count: progress.remainingToday,
            })}
          </span>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-background/60 dark:bg-background/40"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={progress.dailyLimit}
          aria-valuenow={progress.cappedReviewed}
          aria-label={t("study.progress.progressAria")}
        >
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${progress.percent}%` }}
          />
        </div>
      </div>
    </header>
  );
}
