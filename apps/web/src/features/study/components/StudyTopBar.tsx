import type { AiEvaluation, StudyMode } from "@english-learning/shared";
import { Settings, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MODES } from "../constants";

interface StudyTopBarProps {
  /** Active exercise step, or null when the summary is shown. */
  activeMode: StudyMode | null;
  results: Partial<Record<StudyMode, AiEvaluation>>;
  /** Completed steps are clickable only while exercising. */
  interactive: boolean;
  onSelectMode: (mode: StudyMode) => void;
  onExit: () => void;
  onOpenSettings: () => void;
}

export function StudyTopBar({
  activeMode,
  results,
  interactive,
  onSelectMode,
  onExit,
  onOpenSettings,
}: StudyTopBarProps) {
  const { t } = useTranslation();

  return (
    <div className="flex shrink-0 items-center gap-2 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-2 md:px-0 md:pt-0 md:pb-0">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-10 shrink-0 rounded-full"
        aria-label={t("study.training.exit")}
        onClick={onExit}
      >
        <X className="size-5" />
      </Button>

      <fieldset className="m-0 flex min-w-0 flex-1 items-center gap-1.5 border-0 p-0">
        <legend className="sr-only">{t("study.training.progressAria")}</legend>
        {MODES.map((mode, index) => {
          const result = results[mode];
          const active = activeMode === mode;
          const clickable = interactive && !!result;
          const label = t(`study.training.tabs.${mode}`);
          const score = result ? result.score : null;
          return (
            <button
              key={mode}
              type="button"
              disabled={!clickable}
              aria-current={active ? "step" : undefined}
              aria-label={
                score === null
                  ? `${t("study.training.stepAria", { step: index + 1 })}, ${label} — ${t("study.training.pending")}`
                  : `${t("study.training.stepAria", { step: index + 1 })}, ${label} — ${t("study.training.scoreOf", { score })}`
              }
              title={label}
              onClick={() => onSelectMode(mode)}
              className={cn(
                "flex min-w-0 flex-1 items-center py-2",
                clickable ? "cursor-pointer" : "cursor-default",
              )}
            >
              <span
                className={cn(
                  "block h-1.5 w-full rounded-full transition-colors",
                  result
                    ? result.isCorrect
                      ? "bg-emerald-500"
                      : "bg-amber-500"
                    : active
                      ? "bg-foreground/50"
                      : "bg-muted",
                  clickable && !active && "opacity-70 hover:opacity-100",
                )}
              />
            </button>
          );
        })}
      </fieldset>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-10 shrink-0 rounded-full"
        aria-label={t("study.training.settings")}
        onClick={onOpenSettings}
      >
        <Settings className="size-5" />
      </Button>
    </div>
  );
}
