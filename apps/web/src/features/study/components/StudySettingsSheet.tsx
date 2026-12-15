import type {
  Category,
  Level,
  StudyDifficulty,
} from "@english-learning/shared";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { CategorySelect } from "@/features/words/components/CategorySelect";
import { DIFFICULTIES, LEVELS } from "../constants";

interface StudySettingsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  category: string;
  onCategoryChange: (slug: string) => void;
  level: Level | "all";
  onLevelChange: (level: Level | "all") => void;
  difficulty: StudyDifficulty;
  onDifficultyChange: (difficulty: StudyDifficulty) => void;
}

export function StudySettingsSheet({
  open,
  onOpenChange,
  categories,
  category,
  onCategoryChange,
  level,
  onLevelChange,
  difficulty,
  onDifficultyChange,
}: StudySettingsSheetProps) {
  const { t } = useTranslation();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader className="pb-2">
          <SheetTitle>{t("study.training.settingsTitle")}</SheetTitle>
          <SheetDescription>
            {t("study.training.settingsDescription")}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-4 px-4 pb-4">
          <div className="space-y-1.5">
            <p className="text-sm font-medium">
              {t("study.training.category")}
            </p>
            <CategorySelect
              categories={categories}
              value={category}
              onChange={(slug) => {
                onCategoryChange(slug);
                onOpenChange(false);
              }}
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-medium">{t("study.training.level")}</p>
            <Select
              value={level}
              onValueChange={(value) => {
                onLevelChange(value as Level | "all");
                onOpenChange(false);
              }}
            >
              <SelectTrigger
                aria-label={t("study.training.levelAria")}
                className="h-12 w-full rounded-lg text-base"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t("study.training.allLevels")}
                </SelectItem>
                {LEVELS.map((l) => (
                  <SelectItem key={l} value={l}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">
              {t("study.training.difficulty")}
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {DIFFICULTIES.map(({ value, labelKey }) => (
                <Button
                  key={value}
                  type="button"
                  variant={difficulty === value ? "default" : "outline"}
                  className="h-11 text-base"
                  aria-pressed={difficulty === value}
                  onClick={() => {
                    onDifficultyChange(value);
                    onOpenChange(false);
                  }}
                >
                  {t(labelKey)}
                </Button>
              ))}
            </div>
          </fieldset>
        </div>
      </SheetContent>
    </Sheet>
  );
}
