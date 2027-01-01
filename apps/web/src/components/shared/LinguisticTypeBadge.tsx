import type { LinguisticType } from "@english-learning/shared";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Restrained per-type tints: low-opacity surface + matching soft text. */
const TYPE_BADGE_CLASS: Record<LinguisticType, string> = {
  VOCAB: "bg-sky-500/10 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300",
  PHRASAL_VERB:
    "bg-violet-500/10 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
  IDIOM:
    "bg-amber-500/12 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
  COLLOCATION:
    "bg-teal-500/10 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300",
  SLANG: "bg-pink-500/10 text-pink-700 dark:bg-pink-400/15 dark:text-pink-300",
  REDUCTION:
    "bg-orange-500/10 text-orange-700 dark:bg-orange-400/15 dark:text-orange-300",
  CONTRACTION:
    "bg-cyan-500/10 text-cyan-700 dark:bg-cyan-400/15 dark:text-cyan-300",
  FALSE_FRIEND:
    "bg-rose-500/10 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300",
  TAG_QUESTION:
    "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
  COMPOUND_OR_BLEND:
    "bg-indigo-500/10 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300",
};

export function LinguisticTypeBadge({
  type,
  className,
}: {
  type: LinguisticType;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <Badge
      variant="ghost"
      className={cn(
        "border-transparent font-medium",
        TYPE_BADGE_CLASS[type],
        className,
      )}
    >
      {t(`linguistic.types.${type}`)}
    </Badge>
  );
}
