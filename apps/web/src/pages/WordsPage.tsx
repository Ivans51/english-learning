import type { Word } from "@english-learning/shared";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCategories } from "@/features/categories/hooks/useCategories";
import {
  type AddWordMode,
  AddWordSheet,
} from "@/features/words/components/AddWordSheet";
import { AiPracticeDialog } from "@/features/words/components/AiPracticeDialog";
import { BulkAddWordsDialog } from "@/features/words/components/BulkAddWordsDialog";
import { RegisterWordDialog } from "@/features/words/components/RegisterWordDialog";
import { StudySheet } from "@/features/words/components/StudySheet";
import { WordCard } from "@/features/words/components/WordCard";
import { type Scope, WordFilter } from "@/features/words/components/WordFilter";
import { useDeleteWord } from "@/features/words/hooks/useDeleteWord";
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
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [studyWords, setStudyWords] = useState<Word[]>([]);
  const [practiceWordId, setPracticeWordId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Word | null>(null);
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
  const deleteMutation = useDeleteWord();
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

  // Close the action sheet before opening a dialog so the two overlays never
  // fight over focus; the short delay lets the sheet finish its exit animation.
  const chooseAddMode = (mode: AddWordMode) => {
    setAddMenuOpen(false);
    window.setTimeout(() => {
      if (mode === "single") setDialogOpen(true);
      else setBulkDialogOpen(true);
    }, 220);
  };

  const startStudyFiltered = () => {
    if (words.length === 0) return;
    setStudyWords([...words]);
  };

  // Client-side filter: hide mastered words when toggle is ON
  const words = hideMastered
    ? allWords.filter((w) => w.progress?.status !== "mastered")
    : allWords;
  // Use filtered count for display (matches what user sees)
  const displayCount = words.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  // Ensure word cards update after a study session closes (fresh progress from DB).
  const prevStudyWords = useRef(studyWords);
  useEffect(() => {
    if (prevStudyWords.current.length > 0 && studyWords.length === 0) {
      queryClient.invalidateQueries({ queryKey: ["words"] });
    }
    prevStudyWords.current = studyWords;
  }, [studyWords, queryClient]);
  const practiceWord = practiceWordId
    ? (words.find((w) => w.id === practiceWordId) ?? null)
    : null;

  return (
    <div className="space-y-4 pb-10 md:space-y-6 md:pb-0">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="text-3xl font-bold tracking-tight">
            {t("words.title")}
          </h2>
          <p className="hidden text-base text-muted-foreground md:block">
            {t("words.subtitle")}
          </p>
          <p className="hidden text-base font-medium text-muted-foreground md:block">
            {t("words.countOf", { shown: displayCount, total })}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-full bg-muted px-3 py-1 text-sm font-medium text-muted-foreground tabular-nums md:hidden">
            {t("words.count", { count: total })}
          </span>
          <Button
            type="button"
            className="h-10 text-base bg-green-600 text-white hover:bg-green-700"
            onClick={startStudyFiltered}
            disabled={words.length === 0}
          >
            {t("words.study")}
          </Button>
          <div className="hidden items-center gap-2 md:flex">
            <RegisterWordDialog
              triggerClassName="h-10 text-base"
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
            <BulkAddWordsDialog
              triggerClassName="h-10 text-base"
              open={bulkDialogOpen}
              onOpenChange={setBulkDialogOpen}
            />
          </div>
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
          <p className="text-base font-medium text-destructive">
            {t("words.loadError")}
          </p>
          <p className="text-base text-muted-foreground">
            {(error as ApiError).message}
          </p>
        </div>
      ) : isLoading ? (
        <p className="text-base text-muted-foreground">{t("words.loading")}</p>
      ) : words.length === 0 ? (
        <p className="text-base text-muted-foreground">{t("words.empty")}</p>
      ) : (
        <ul className="space-y-2.5">
          {words.map((word) => (
            <li key={word.id}>
              <WordCard
                word={word}
                hideTranslation={hideTranslation}
                showMineBadge={scope === "all"}
                isExplaining={
                  explainMutation.isPending &&
                  explainMutation.variables === word.id
                }
                onExplain={(wordId) => explainMutation.mutate(wordId)}
                onPractice={(_wordId) => setStudyWords([word])}
                onDelete={(wordId) =>
                  setDeleteTarget(words.find((w) => w.id === wordId) ?? null)
                }
              />
            </li>
          ))}
        </ul>
      )}

      {!isLoading && !error && totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 pt-3">
          <Button
            variant="outline"
            className="h-11 flex-1 text-base sm:flex-none"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
          >
            <ChevronLeft />
            {t("words.previous")}
          </Button>
          <span className="shrink-0 text-base font-medium text-muted-foreground">
            {t("words.pageOf", { page, total: totalPages })}
          </span>
          <Button
            variant="outline"
            className="h-11 flex-1 text-base sm:flex-none"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
          >
            {t("words.next")}
            <ChevronRight />
          </Button>
        </div>
      )}

      <StudySheet
        words={studyWords}
        open={studyWords.length > 0}
        onOpenChange={(open) => !open && setStudyWords([])}
      />

      {practiceWord && (
        <AiPracticeDialog
          word={practiceWord}
          open
          onOpenChange={(open) => !open && setPracticeWordId(null)}
        />
      )}

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="text-base sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl">
              {t("words.deleteTitle")}
            </DialogTitle>
            <DialogDescription className="text-base">
              {t("words.deleteDescription", {
                term: deleteTarget?.term ?? "",
              })}
            </DialogDescription>
          </DialogHeader>
          {deleteMutation.error && (
            <p className="text-base text-destructive">
              {(deleteMutation.error as ApiError).message}
            </p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              className="h-11 text-base"
              onClick={() => setDeleteTarget(null)}
              disabled={deleteMutation.isPending}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="destructive"
              className="h-11 text-base"
              disabled={deleteMutation.isPending}
              onClick={() =>
                deleteTarget &&
                deleteMutation.mutate(deleteTarget.id, {
                  onSuccess: () => setDeleteTarget(null),
                })
              }
            >
              {deleteMutation.isPending
                ? t("common.deleting")
                : t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Button
        type="button"
        className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 size-14 rounded-full shadow-lg md:hidden"
        aria-label={t("words.addWord")}
        onClick={() => setAddMenuOpen(true)}
      >
        <Plus className="size-7" />
      </Button>

      <AddWordSheet
        open={addMenuOpen}
        onOpenChange={setAddMenuOpen}
        onSelect={chooseAddMode}
      />
    </div>
  );
}
