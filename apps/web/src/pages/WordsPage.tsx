import type {
  LearningItem,
  LinguisticType,
  SaveLearningItemInput,
  UpdateLearningItemInput,
  VaultMastery,
} from "@english-learning/shared";
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Languages,
  Plus,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ItemFormDialog } from "@/features/vault/components/ItemFormDialog";
import { VaultDetailSheet } from "@/features/vault/components/VaultDetailSheet";
import {
  VaultFilters,
  type VaultStatusFilter,
} from "@/features/vault/components/VaultFilters";
import { VaultItemCard } from "@/features/vault/components/VaultItemCard";
import {
  useArchiveLearningItem,
  useDeleteLearningItem,
  useSaveLearningItem,
  useUpdateLearningItem,
  useVault,
} from "@/features/vault/hooks/useVault";
import type { ApiError } from "@/lib/api";

const PAGE_SIZE = 20;

export default function WordsPage() {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const [type, setType] = useState<LinguisticType | undefined>();
  const [mastery, setMastery] = useState<VaultMastery | undefined>();
  const [status, setStatus] = useState<VaultStatusFilter>("active");
  const [page, setPage] = useState(1);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editItem, setEditItem] = useState<LearningItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LearningItem | null>(null);
  const [noticeError, setNoticeError] = useState<string | null>(null);

  const {
    items,
    total,
    page: currentPage,
    limit,
    isLoading,
    isFetching,
    error,
  } = useVault({
    q: q || undefined,
    type,
    mastery,
    status,
    page,
    limit: PAGE_SIZE,
  });

  const addMutation = useSaveLearningItem();
  const updateMutation = useUpdateLearningItem();
  const archiveMutation = useArchiveLearningItem();
  const deleteMutation = useDeleteLearningItem();

  const changeQ = useCallback((value: string) => {
    setQ(value);
    setPage(1);
  }, []);
  const changeType = useCallback((value: LinguisticType | undefined) => {
    setType(value);
    setPage(1);
  }, []);
  const changeMastery = useCallback((value: VaultMastery | undefined) => {
    setMastery(value);
    setPage(1);
  }, []);
  const changeStatus = useCallback((value: VaultStatusFilter) => {
    setStatus(value);
    setPage(1);
  }, []);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  useEffect(() => {
    if (!isLoading && !isFetching && !error && page > totalPages) {
      setPage(totalPages);
    }
  }, [error, isFetching, isLoading, page, totalPages]);

  const selectedItem =
    selectedId !== null
      ? (items.find((item) => item.id === selectedId) ?? null)
      : null;

  useEffect(() => {
    if (selectedId && !isLoading && !isFetching && !selectedItem) {
      setSelectedId(null);
    }
  }, [isFetching, isLoading, selectedId, selectedItem]);

  const openAdd = () => {
    addMutation.reset();
    setNoticeError(null);
    setAddOpen(true);
  };

  const submitAdd = (input: SaveLearningItemInput) => {
    addMutation.mutate(input, {
      onSuccess: () => setAddOpen(false),
    });
  };

  const submitEdit = (input: UpdateLearningItemInput) => {
    if (!editItem) return;
    const itemId = editItem.id;
    updateMutation.mutate(
      { itemId, input },
      {
        onSuccess: () => setEditItem(null),
        onError: (err) => {
          if ((err as ApiError).status === 404) {
            setEditItem(null);
            setSelectedId(null);
            setNoticeError((err as ApiError).message);
          }
        },
      },
    );
  };

  const toggleArchive = (item: LearningItem, archived: boolean) => {
    setNoticeError(null);
    archiveMutation.mutate(
      { itemId: item.id, archived },
      {
        onSuccess: () => setSelectedId(null),
        onError: (err) => {
          if ((err as ApiError).status === 404) {
            setSelectedId(null);
            setNoticeError((err as ApiError).message);
          }
        },
      },
    );
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    deleteMutation.mutate(deleteTarget.id, {
      onSuccess: () => {
        setDeleteTarget(null);
        setSelectedId(null);
      },
      onError: (err) => {
        if ((err as ApiError).status === 404) {
          setDeleteTarget(null);
          setSelectedId(null);
          setNoticeError((err as ApiError).message);
        }
      },
    });
  };

  const archiveError =
    archiveMutation.error && archiveMutation.variables?.itemId === selectedId
      ? (archiveMutation.error as ApiError).message
      : null;

  return (
    <div className="space-y-4 pb-24 md:space-y-6 md:pb-0">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="text-3xl font-bold tracking-tight">
            {t("vault.title")}
          </h2>
          <p className="hidden text-base text-muted-foreground md:block">
            {t("vault.subtitle")}
          </p>
          <p className="text-sm font-medium text-muted-foreground">
            {t("vault.countOf", { shown: items.length, total })}
          </p>
        </div>
        <Button
          type="button"
          className="h-11 shrink-0 px-4 text-base"
          onClick={openAdd}
        >
          <Plus className="size-4" />
          {t("vault.addItem")}
        </Button>
      </div>

      <VaultFilters
        q={q}
        onQChange={changeQ}
        type={type}
        onTypeChange={changeType}
        mastery={mastery}
        onMasteryChange={changeMastery}
        status={status}
        onStatusChange={changeStatus}
      />

      {noticeError && (
        <div
          className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
          role="alert"
        >
          {t("vault.actionError")} {noticeError}
        </div>
      )}

      {error ? (
        <div className="space-y-1">
          <p className="text-base font-medium text-destructive">
            {t("vault.loadError")}
          </p>
          <p className="text-base text-muted-foreground">
            {(error as ApiError).message}
          </p>
        </div>
      ) : isLoading ? (
        <p className="text-base text-muted-foreground">{t("vault.loading")}</p>
      ) : items.length === 0 ? (
        status === "archived" ? (
          <section className="rounded-2xl border bg-card p-8 text-center">
            <p className="text-base text-muted-foreground">
              {t("vault.emptyArchived")}
            </p>
          </section>
        ) : (
          <section className="space-y-4 rounded-2xl border bg-card p-6 sm:p-8">
            <div className="space-y-1">
              <h3 className="text-lg font-semibold tracking-tight">
                {t("vault.emptyTitle")}
              </h3>
              <p className="text-base text-muted-foreground">
                {t("vault.empty")}
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button asChild className="h-11 text-base sm:flex-1">
                <Link to="/translate">
                  <Languages className="size-4" />
                  {t("vault.emptyAnalyze")}
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-11 text-base sm:flex-1"
              >
                <Link to="/discover">
                  <Compass className="size-4" />
                  {t("vault.emptyDiscover")}
                </Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="h-11 text-base sm:flex-1"
                onClick={openAdd}
              >
                <Plus className="size-4" />
                {t("vault.addItem")}
              </Button>
            </div>
          </section>
        )
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-2xl border bg-card">
          {items.map((item) => (
            <VaultItemCard
              key={item.id}
              item={item}
              onSelect={(next) => {
                setNoticeError(null);
                archiveMutation.reset();
                setSelectedId(next.id);
              }}
            />
          ))}
        </div>
      )}

      {!isLoading && !error && totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 pt-3">
          <Button
            variant="outline"
            className="h-11 flex-1 text-base sm:flex-none"
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            disabled={currentPage <= 1}
          >
            <ChevronLeft />
            {t("vault.previous")}
          </Button>
          <span className="shrink-0 text-base font-medium text-muted-foreground">
            {t("vault.pageOf", { page: currentPage, total: totalPages })}
          </span>
          <Button
            variant="outline"
            className="h-11 flex-1 text-base sm:flex-none"
            onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
            disabled={currentPage >= totalPages}
          >
            {t("vault.next")}
            <ChevronRight />
          </Button>
        </div>
      )}

      <VaultDetailSheet
        item={selectedItem}
        open={selectedItem !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
        onEdit={(item) => {
          setSelectedId(null);
          updateMutation.reset();
          setEditItem(item);
        }}
        onArchiveToggle={toggleArchive}
        onDelete={(item) => {
          deleteMutation.reset();
          setDeleteTarget(item);
        }}
        archivePending={archiveMutation.isPending}
        archiveError={archiveError}
      />

      <ItemFormDialog
        mode="create"
        open={addOpen}
        onOpenChange={setAddOpen}
        onSubmit={submitAdd}
        isSubmitting={addMutation.isPending}
        error={
          addMutation.error ? (addMutation.error as ApiError).message : null
        }
      />

      {editItem && (
        <ItemFormDialog
          mode="edit"
          item={editItem}
          open={editItem !== null}
          onOpenChange={(open) => {
            if (!open) setEditItem(null);
          }}
          onSubmit={submitEdit}
          isSubmitting={updateMutation.isPending}
          error={
            updateMutation.error
              ? (updateMutation.error as ApiError).message
              : null
          }
        />
      )}

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="text-base sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl">
              {t("vault.deleteTitle")}
            </DialogTitle>
            <DialogDescription className="text-base">
              {t("vault.deleteDescription", {
                term: deleteTarget?.term ?? "",
              })}
            </DialogDescription>
          </DialogHeader>
          {deleteMutation.error && (
            <p className="text-base text-destructive" role="alert">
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
              onClick={confirmDelete}
            >
              {deleteMutation.isPending
                ? t("common.deleting")
                : t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
