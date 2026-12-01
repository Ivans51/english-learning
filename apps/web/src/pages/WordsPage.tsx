import { useState } from "react";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { useCategories } from "@/features/categories/hooks/useCategories";
import { RegisterWordDialog } from "@/features/words/components/RegisterWordDialog";
import { WordCard } from "@/features/words/components/WordCard";
import { WordFilter } from "@/features/words/components/WordFilter";
import { useExplainWord } from "@/features/words/hooks/useExplainWord";
import { useRegisterWord } from "@/features/words/hooks/useRegisterWord";
import { useWords } from "@/features/words/hooks/useWords";
import type { ApiError } from "@/lib/api";

export default function WordsPage() {
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);

  const { data: categories = [] } = useCategories();
  const { data: words = [], isLoading, error } = useWords({ category, q });
  const registerMutation = useRegisterWord();
  const explainMutation = useExplainWord();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Words</h2>
          <p className="text-sm text-muted-foreground">
            Catalog words plus the ones you registered.
          </p>
        </div>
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

      <WordFilter
        categories={categories}
        selected={category}
        onSelect={setCategory}
        search={q}
        onSearch={setQ}
      />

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
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
