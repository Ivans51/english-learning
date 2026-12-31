import { CheckCircle2, Languages } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  type StudySessionCounts,
  summarizeStudySession,
} from "../study.helpers";

export function StudySummary({
  session,
  onRestart,
}: {
  session: StudySessionCounts;
  onRestart: () => void;
}) {
  const { t } = useTranslation();
  const summary = summarizeStudySession(session);

  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5 text-center">
      <CheckCircle2 className="mx-auto size-10 text-primary" />
      <div className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight">
          {t("study.summary.title")}
        </h2>
        <p className="text-base text-muted-foreground">
          {t("study.summary.subtitle", { count: summary.answered })}
        </p>
      </div>

      <dl className="grid grid-cols-3 divide-x divide-border rounded-xl bg-muted/40 py-3 text-center">
        <div>
          <dt className="text-xs font-medium text-muted-foreground">
            {t("study.summary.correct")}
          </dt>
          <dd className="text-xl font-bold">{summary.correct}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-muted-foreground">
            {t("study.summary.incorrect")}
          </dt>
          <dd className="text-xl font-bold">{summary.incorrect}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-muted-foreground">
            {t("study.summary.skipped")}
          </dt>
          <dd className="text-xl font-bold">{summary.skipped}</dd>
        </div>
      </dl>

      <p className="text-base">
        {t("study.summary.accuracy")}:{" "}
        <span className="font-semibold">{summary.accuracy}%</span>
      </p>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button className="h-11 flex-1 text-base" onClick={onRestart}>
          {t("study.summary.restart")}
        </Button>
        <Button asChild variant="outline" className="h-11 flex-1 text-base">
          <Link to="/words">
            <Languages className="size-4" />
            {t("study.summary.backToVault")}
          </Link>
        </Button>
      </div>
      <Button asChild variant="ghost" className="h-11 text-base">
        <Link to="/translate">{t("study.summary.analyze")}</Link>
      </Button>
    </section>
  );
}
