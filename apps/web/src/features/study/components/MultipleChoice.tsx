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
              "flex w-full items-start gap-3 rounded-xl border p-3 text-left text-base transition-colors disabled:opacity-60",
              selected ? "border-primary bg-primary/10" : "hover:bg-muted/60",
            )}
          >
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold",
                selected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border",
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
