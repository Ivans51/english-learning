import type { LearningItem } from "@english-learning/shared";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LinguisticTypeBadge } from "@/components/shared/LinguisticTypeBadge";
import { Badge } from "@/components/ui/badge";
import { masteryBand } from "../vault.helpers";
import { NextReviewLabel } from "./NextReviewLabel";

export function VaultItemCard({
  item,
  onSelect,
}: {
  item: LearningItem;
  onSelect: (item: LearningItem) => void;
}) {
  const { t } = useTranslation();
  const band = masteryBand(item.srs.masteryLevel);

  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      aria-label={t("vault.detailsAria", { term: item.term })}
      className="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left outline-none transition hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50 active:bg-muted/70"
    >
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="truncate text-base font-semibold text-foreground">
            {item.term}
          </span>
          <LinguisticTypeBadge type={item.type} />
          <Badge variant="secondary">{t(`vault.mastery.${band}`)}</Badge>
        </div>
        <p className="truncate text-sm text-muted-foreground">
          {item.translation}
        </p>
        <p className="text-xs text-muted-foreground">
          <NextReviewLabel nextReviewAt={item.srs.nextReviewAt} />
        </p>
      </div>
      <ChevronRight
        className="mt-1 size-4 shrink-0 text-muted-foreground/60"
        aria-hidden
      />
    </button>
  );
}
