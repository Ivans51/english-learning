import type { StudyExercisePublic } from "@english-learning/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { LinguisticTypeBadge } from "@/components/shared/LinguisticTypeBadge";
import { Badge } from "@/components/ui/badge";
import { TokenizedText } from "./TokenizedText";

export function ExerciseShell({
  exercise,
  children,
}: {
  exercise: StudyExercisePublic;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <LinguisticTypeBadge type={exercise.type} />
        <Badge variant="secondary">{t(`study.kinds.${exercise.kind}`)}</Badge>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium text-muted-foreground">
          {t("study.exercise.promptLabel")}
        </p>
        <p className="text-base font-medium">{exercise.prompt}</p>
        <p className="text-lg leading-relaxed">
          <TokenizedText text={exercise.stem} />
        </p>
      </div>
      {children}
    </section>
  );
}
