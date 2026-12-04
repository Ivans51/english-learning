import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { useCategories } from "@/features/categories/hooks/useCategories";
import { AiPracticeDialog } from "@/features/words/components/AiPracticeDialog";
import { RegisterWordDialog } from "@/features/words/components/RegisterWordDialog";
import { StudySheet } from "@/features/words/components/StudySheet";
import { WordCard } from "@/features/words/components/WordCard";
import { type Scope, WordFilter } from "@/features/words/components/WordFilter";
import { useExplainWord } from "@/features/words/hooks/useExplainWord";
import { useRegisterWord } from "@/features/words/hooks/useRegisterWord";
import { useWords } from "@/features/words/hooks/useWords";
import type { ApiError } from "@/lib/api";

export default function WordsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<Scope>("all");
  const [hideTranslation, setHideTranslation] = useState(true);
  const [hideMastered, setHideMastered] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [studyWordId, setStudyWordId] = useState<string | null>(null);
  const [practiceWordId, setPracticeWordId] = useState<string | null>(null);

  const { data: categories = [] } = useCategories();
  const {
    words: allWords = [],
    total,
    isLoading,
    error,
  } = useWords({
    category,
    q,
    scope,
  });
  const registerMutation = useRegisterWord();
  const explainMutation = useExplainWord();

  // Client-side filter: hide mastered words when toggle is ON
  const words = hideMastered
    ? allWords.filter((w) => w.progress?.status !== "mastered")
    : allWords;
  // Use filtered count for display (matches what user sees)
  const displayCount = words.length;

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
          <h2 className="text-lg font-semibold">{t("words.title")}</h2>
          <p className="text-sm text-muted-foreground">{t("words.subtitle")}</p>
          <p className="text-sm text-muted-foreground mt-1">{t("words.count", { count: displayCount })}</p>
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

      <WordFilter
        categories={categories}
        selected={category}
        onSelect={setCategory}
        search={q}
        onSearch={setQ}
        scope={scope}
        onScope={setScope}
        hideTranslation={hideTranslation}
        onHideTranslation={setHideTranslation}
        hideMastered={hideMastered}
        onHideMastered={setHideMastered}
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
          <p className="text-destructive">{t("words.loadError")}</p>
          <p className="text-sm text-muted-foreground">
            {(error as ApiError).message}
          </p>
        </div>
      ) : isLoading ? (
        <p>{t("words.loading")}</p>
      ) : words.length === 0 ? (
        <p className="text-muted-foreground">{t("words.empty")}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {words.map((word) => (
            <li key={word.id} className="h-full">
              <WordCard
                word={word}
                hideTranslation={hideTranslation}
                isExplaining={
                  explainMutation.isPending &&
                  explainMutation.variables === word.id
                }
                onExplain={(wordId) => explainMutation.mutate(wordId)}
                onPractice={(wordId) => setStudyWordId(wordId)}
              />
            </li>
          ))}
        </ul>
      )}

      <StudySheet
        word={words.find((w) => w.id === studyWordId) ?? null}
        open={studyWordId !== null}
        onOpenChange={(open) => !open && setStudyWordId(null)}
        onPractice={(wordId) => {
          setStudyWordId(null);
          setPracticeWordId(wordId);
        }}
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
