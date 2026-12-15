import type { Word } from "@english-learning/shared";
import { Volume2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface StudyWordHeaderProps {
  word: Word;
  step: number;
  label: string;
  speakingWord: boolean;
  onListen: () => void;
}

export function StudyWordHeader({
  word,
  step,
  label,
  speakingWord,
  onListen,
}: StudyWordHeaderProps) {
  const { t } = useTranslation();
  const meta = [word.phonetic, word.level, word.category?.name]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-2 px-2 text-center">
      <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
        {t("study.training.stepBadge", { step, label })}
      </p>
      <div className="flex items-center justify-center gap-1">
        <h2 className="min-w-0 break-words text-3xl font-bold tracking-tight">
          {word.term}
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 shrink-0 rounded-full"
          aria-label={t("study.training.listenWord", { term: word.term })}
          disabled={speakingWord}
          onClick={onListen}
        >
          <Volume2 className={cn("size-5", speakingWord && "animate-pulse")} />
        </Button>
      </div>
      {meta && (
        <p className="break-words text-sm text-muted-foreground">{meta}</p>
      )}
    </div>
  );
}
