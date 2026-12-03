import type { Word } from "@english-learning/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCheckWord } from "../hooks/useCheckWord";
import { PracticeExercise } from "./PracticeExercise";

/**
 * Phase B — AI practice as its own modal. Can be opened from the study panel's
 * last step or directly from a word card. Credits the "context" check on pass.
 */
export function AiPracticeDialog({
  word,
  open,
  onOpenChange,
  onCredit,
  onDone,
}: {
  word: Word;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCredit?: (ok: boolean) => void;
  onDone?: () => void;
}) {
  const checkMutation = useCheckWord();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-black/30 supports-backdrop-filter:backdrop-blur-md"
        className="flex max-h-[90vh] w-full flex-col gap-0 p-0 text-base sm:max-w-lg"
      >
        <DialogTitle className="sr-only">AI practice</DialogTitle>
        <DialogDescription className="sr-only">
          Practise using “{word.term}”.
        </DialogDescription>
        <div className="h-[60vh] p-4">
          <PracticeExercise
            word={word}
            onCredit={(ok) => {
              if (onCredit) return onCredit(ok);
              if (ok) {
                checkMutation.mutate({
                  wordId: word.id,
                  input: { check: "context", passed: true },
                });
              }
            }}
            onDone={() => {
              onOpenChange(false);
              onDone?.();
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
