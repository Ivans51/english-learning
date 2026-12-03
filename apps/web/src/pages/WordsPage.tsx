import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { useCategories } from "@/features/categories/hooks/useCategories";
import { AiPracticeDialog } from "@/features/words/components/AiPracticeDialog";
import { RegisterWordDialog } from "@/features/words/components/RegisterWordDialog";
import { StudySheet } from "@/features/words/components/StudySheet";
import { WordCard } from "@/features/words/components/WordCard";
import { WordFilter } from "@/features/words/components/WordFilter";
import { useExplainWord } from "@/features/words/hooks/useExplainWord";
import { useRegisterWord } from "@/features/words/hooks/useRegisterWord";
import { useWords } from "@/features/words/hooks/useWords";
import type { ApiError } from "@/lib/api";

export default function WordsPage() {
  const queryClient = useQueryClient();
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<"all" | "official" | "mine">("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [studyWordId, setStudyWordId] = useState<string | null>(null);
  const [practiceWordId, setPracticeWordId] = useState<string | null>(null);

  const { data: categories = [] } = useCategories();
  const {
    data: words = [],
    isLoading,
    error,
  } = useWords({
    category,
    q,
    scope,
  });
  const registerMutation = useRegisterWord();
  const explainMutation = useExplainWord();

  // Ensure word cards update after a study session closes (fresh progress from DB).
  const prevStudyWordId = useRef(studyWordId);
  useEffect(() => {
    if (prevStudyWordId.current !== null && studyWordId === null) {
      queryClient.invalidateQueries({ queryKey: ["words"] });
    }
    prevStudyWordId.current = studyWordId;
  }, [studyWordId, queryClient]);
  const practiceWord = practiceWordId
    ? (words.find((w) => w.id === practiceWordId) ?? null)
    : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Words</h2>
          <p className="text-sm text-muted-foreground">
            Catalog words plus the ones you registered.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RegisterWordDialog
            open={dialogOpen}
            onOpenChange={setDialogOpen}
            categories={categories}
            onSubmit={(input) =>
              registerMutation.mutate(input, {
                onSuccess: () => setDialogOpen(false),
              })
            }
            isSubmitting={registerMutation.isPending}
            error={
              registerMutation.error
                ? (registerMutation.error as ApiError).message
                : null
            }
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <WordFilter
          categories={categories}
          selected={category}
          onSelect={setCategory}
          search={q}
          onSearch={setQ}
        />
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Scope</span>
          <select
            className="rounded-md border bg-background px-2 py-1 text-sm"
            value={scope}
            onChange={(e) =>
              setScope(e.target.value as "all" | "official" | "mine")
            }
          >
            <option value="all">All</option>
            <option value="official">Official</option>
            <option value="mine">Mine</option>
          </select>
        </label>
      </div>

      {explainMutation.error && (
        <AiErrorNotice
          error={explainMutation.error as ApiError}
          onRetry={
            explainMutation.variables
              ? () => explainMutation.mutate(explainMutation.variables)
              : undefined
          }
        />
      )}

      {error ? (
        <div className="space-y-1">
          <p className="text-destructive">Could not load words.</p>
          <p className="text-sm text-muted-foreground">
            {(error as ApiError).message}
          </p>
        </div>
      ) : isLoading ? (
        <p>Loading words…</p>
      ) : words.length === 0 ? (
        <p className="text-muted-foreground">
          No words match — try another filter or register one.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {words.map((word) => (
            <li key={word.id}>
              <WordCard
                word={word}
                isExplaining={
                  explainMutation.isPending &&
                  explainMutation.variables === word.id
                }
                onExplain={(wordId) => explainMutation.mutate(wordId)}
                onStudy={(wordId) => setStudyWordId(wordId)}
                onPractice={(wordId) => setPracticeWordId(wordId)}
              />
            </li>
          ))}
        </ul>
      )}

      <StudySheet
        word={words.find((w) => w.id === studyWordId) ?? null}
        open={studyWordId !== null}
        onOpenChange={(open) => !open && setStudyWordId(null)}
      />

      {practiceWord && (
        <AiPracticeDialog
          word={practiceWord}
          open
          onOpenChange={(open) => !open && setPracticeWordId(null)}
        />
      )}
    </div>
  );
}
