import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { Button } from "@/components/ui/button";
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
  const [scope, setScope] = useState<Scope>("mine");
  const [hideTranslation, setHideTranslation] = useState(true);
  const [hideMastered, setHideMastered] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [studyWordId, setStudyWordId] = useState<string | null>(null);
  const [practiceWordId, setPracticeWordId] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const { data: categories = [] } = useCategories();
  const {
    words: allWords = [],
    total,
    limit,
    isLoading,
    error,
  } = useWords({
    category,
    q,
    scope,
    page,
  });
  const registerMutation = useRegisterWord();
  const explainMutation = useExplainWord();

  // Changing a filter returns to the first page. These setters must be stable
  // (useCallback) because WordFilter's debounce effect depends on onSearch.
  const changeCategory = useCallback((value: string) => {
    setCategory(value);
    setPage(1);
  }, []);
  const changeQuery = useCallback((value: string) => {
    setQ(value);
    setPage(1);
  }, []);
  const changeScope = useCallback((value: Scope) => {
    setScope(value);
    setPage(1);
  }, []);

  // Client-side filter: hide mastered words when toggle is ON
  const words = hideMastered
    ? allWords.filter((w) => w.progress?.status !== "mastered")
    : allWords;
  // Use filtered count for display (matches what user sees)
  const displayCount = words.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));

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
          <p className="text-sm text-muted-foreground mt-1">
            {t("words.countOf", { shown: displayCount, total })}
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

      <WordFilter
        categories={categories}
        selected={category}
        onSelect={changeCategory}
        search={q}
        onSearch={changeQuery}
        scope={scope}
        onScope={changeScope}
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
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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

      {!isLoading && !error && totalPages > 1 && (
        <div className="flex items-center justify-between gap-2 pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
          >
            <ChevronLeft />
            {t("words.previous")}
          </Button>
          <span className="text-sm text-muted-foreground">
            {t("words.pageOf", { page, total: totalPages })}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
          >
            {t("words.next")}
            <ChevronRight />
          </Button>
        </div>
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
