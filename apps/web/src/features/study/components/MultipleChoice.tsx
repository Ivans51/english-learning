import type {
  StudyExercisePublic,
  StudyOptionId,
} from "@english-learning/shared";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

export function MultipleChoice({
  exercise,
  selectedOptionId,
  onSelect,
  disabled = false,
}: {
  exercise: StudyExercisePublic;
  selectedOptionId: StudyOptionId | null;
  onSelect: (id: StudyOptionId) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="sr-only">{t("study.exercise.selectOption")}</legend>
      {(exercise.options ?? []).map((option) => {
        const selected = selectedOptionId === option.id;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => onSelect(option.id)}
            className={cn(
              "flex w-full items-start gap-3 rounded-xl p-3 text-left text-base transition-colors disabled:opacity-60",
              selected
                ? "bg-primary/10 ring-1 ring-primary/50"
                : "bg-muted/50 hover:bg-muted",
            )}
          >
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition-colors",
                selected
                  ? "bg-primary text-primary-foreground"
                  : "bg-background/70 text-muted-foreground",
              )}
            >
              {option.id}
            </span>
            <span className="min-w-0 flex-1">{option.text}</span>
          </button>
        );
      })}
    </fieldset>
  );
}
