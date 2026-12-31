import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ShortAnswer({
  value,
  onChange,
  onSubmit,
  disabled = false,
  isSubmitting = false,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (answer: string) => void;
  disabled?: boolean;
  isSubmitting?: boolean;
}) {
  const { t } = useTranslation();
  const trimmed = value.trim();
  const canSubmit = trimmed.length > 0 && !disabled && !isSubmitting;

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSubmit) onSubmit(trimmed);
      }}
    >
      <label htmlFor="study-short-answer" className="block text-sm font-medium">
        {t("study.exercise.shortAnswerLabel")}
      </label>
      <Input
        id="study-short-answer"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t("study.exercise.shortAnswerPlaceholder")}
        disabled={disabled || isSubmitting}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        className="h-12 text-base"
      />
      <Button
        type="submit"
        className="h-11 w-full text-base"
        disabled={!canSubmit}
      >
        {isSubmitting
          ? t("study.exercise.checking")
          : t("study.exercise.check")}
      </Button>
    </form>
  );
}
