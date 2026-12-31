import { useTranslation } from "react-i18next";
import { describeNextReview, formatReviewDate } from "../vault.helpers";

export function NextReviewLabel({
  nextReviewAt,
  className,
}: {
  nextReviewAt: string;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const info = describeNextReview(nextReviewAt);
  const relative =
    info.kind === "due"
      ? t("vault.nextReview.due")
      : info.kind === "today"
        ? t("vault.nextReview.today")
        : info.kind === "tomorrow"
          ? t("vault.nextReview.tomorrow")
          : t("vault.nextReview.inDays", { count: info.days });
  const locale = i18n.language === "es" ? "es" : "en";

  return (
    <span className={className}>
      {relative}
      {info.kind !== "due" && (
        <>
          {" · "}
          <time dateTime={nextReviewAt}>
            {formatReviewDate(info.date, locale)}
          </time>
        </>
      )}
    </span>
  );
}
