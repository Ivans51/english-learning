import type { Word } from "@english-learning/shared";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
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
import { BulkAddWordsDialog } from "@/features/words/components/BulkAddWordsDialog";
import { EditWordDialog } from "@/features/words/components/EditWordDialog";
import { RegisterWordDialog } from "@/features/words/components/RegisterWordDialog";
import { WordDetailSheet } from "@/features/words/components/WordDetailSheet";
import { type Scope, WordFilter } from "@/features/words/components/WordFilter";
import { WordList } from "@/features/words/components/WordList";
import { useDeleteWord } from "@/features/words/hooks/useDeleteWord";
import { useExplainWord } from "@/features/words/hooks/useExplainWord";
import { useRegisterWord } from "@/features/words/hooks/useRegisterWord";
import { useUpdateWord } from "@/features/words/hooks/useUpdateWord";
import { useWords } from "@/features/words/hooks/useWords";
import type { ApiError } from "@/lib/api";

export default function WordsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<Scope>("mine");
  const [hideTranslation, setHideTranslation] = useState(true);
  const [hideMastered, setHideMastered] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [selectedWord, setSelectedWord] = useState<Word | null>(null);
  const [editTarget, setEditTarget] = useState<Word | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Word | null>(null);
  const [page, setPage] = useState(1);

  const { data: categories = [] } = useCategories();
  const {
    words = [],
    total,
    limit,
    isLoading,
    isFetching,
    error,
  } = useWords({
    category,
    q,
    scope,
    hideMastered,
    page,
  });
  const registerMutation = useRegisterWord();
  const deleteMutation = useDeleteWord();
  const explainMutation = useExplainWord();
  const updateMutation = useUpdateWord();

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
  const changeHideMastered = useCallback((value: boolean) => {
    setHideMastered(value);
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

  // `words` and `total` already come filtered and paginated from the server.
  const displayCount = words.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  // Mastery changes can shrink the filtered result set under the current page
  // (e.g. the last row of page 2 becomes mastered with `hideMastered` on).
  // Clamp to the last available page once the new response has arrived, not
  // while a fetch is in flight with stale page data.
  useEffect(() => {
    if (!isLoading && !isFetching && !error && page > totalPages) {
      setPage(totalPages);
    }
  }, [error, isFetching, isLoading, page, totalPages]);

  // Keep the selected word available even when the filtered list drops its
  // row, while still picking up refreshed word data from the list. The effect
  // tracks the id (not the object) so a mutation response updates the open
  // sheet without being overwritten by the stale list row.
  const selectedWordId = selectedWord?.id ?? null;
  useEffect(() => {
    if (!selectedWordId) return;
    const fresh = words.find((w) => w.id === selectedWordId);
    if (fresh) setSelectedWord(fresh);
  }, [selectedWordId, words]);

  // Closing the sheet before opening a dialog avoids two overlays fighting
  // over focus; the delay lets the sheet finish its exit animation.
  const closeSheetThen = (action: () => void) => {
    setSelectedWord(null);
    window.setTimeout(action, 220);
  };

  const startPractice = (word: Word) => {
    setSelectedWord(null);
    navigate(`/study?wordId=${word.id}`);
  };

  // Applied to both the first explanation request and its retry so the open
  // sheet receives the explanation even when the word is no longer in `words`.
  const applyExplanation = (updated: Word) => {
    setSelectedWord((current) =>
      current?.id === updated.id
        ? { ...current, aiExplanation: updated.aiExplanation }
        : current,
    );
  };

  return (
    <div className="space-y-4 pb-24 md:space-y-6 md:pb-0">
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
        onHideMastered={changeHideMastered}
      />

      {explainMutation.error && (
        <AiErrorNotice
          error={explainMutation.error as ApiError}
          onRetry={
            explainMutation.variables
              ? () =>
                  explainMutation.mutate(explainMutation.variables, {
                    onSuccess: applyExplanation,
                  })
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
        <WordList
          words={words}
          hideTranslation={hideTranslation}
          showMineBadge={scope === "all"}
          onSelect={setSelectedWord}
        />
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

      <WordDetailSheet
        word={selectedWord}
        open={selectedWord !== null}
        onOpenChange={(open) => !open && setSelectedWord(null)}
        onStatusChange={setSelectedWord}
        isExplaining={
          explainMutation.isPending &&
          explainMutation.variables === selectedWordId
        }
        showMineBadge={scope === "all"}
        explainError={
          explainMutation.error
            ? (explainMutation.error as ApiError).message
            : null
        }
        onExplain={(wordId) =>
          explainMutation.mutate(wordId, { onSuccess: applyExplanation })
        }
        onPractice={startPractice}
        onEdit={(word) => {
          updateMutation.reset();
          closeSheetThen(() => setEditTarget(word));
        }}
        onDelete={(word) => closeSheetThen(() => setDeleteTarget(word))}
      />

      <EditWordDialog
        word={editTarget}
        open={editTarget !== null}
        onOpenChange={(open) => !open && setEditTarget(null)}
        categories={categories}
        onSubmit={(input) => {
          if (!editTarget) return;
          updateMutation.mutate(
            { wordId: editTarget.id, input },
            { onSuccess: () => setEditTarget(null) },
          );
        }}
        isSubmitting={updateMutation.isPending}
        error={
          updateMutation.error
            ? (updateMutation.error as ApiError).message
            : null
        }
      />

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
