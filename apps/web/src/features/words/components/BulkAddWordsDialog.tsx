import type { Category, CreateWordInput } from "@english-learning/shared";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  type BulkWordResult,
  useBulkRegisterWords,
} from "../hooks/useBulkRegisterWords";

/**
 * "Agregar varias palabras": paste or type several terms separated by commas
 * or new lines and register them all in one go. Words that already exist are
 * skipped instead of failing the whole batch.
 */
export function BulkAddWordsDialog({
  open,
  onOpenChange,
  categories,
  triggerClassName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  triggerClassName?: string;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const { mutate, reset, isPending, data } = useBulkRegisterWords();

  // Split on commas or new lines, trim, and drop duplicates (case-insensitive).
  const terms = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const raw of text.split(/[,\n]/)) {
      const term = raw.trim();
      if (!term) continue;
      const key = term.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(term);
    }
    return result;
  }, [text]);

  useEffect(() => {
    if (!open) {
      setText("");
      setCategoryId("");
      reset();
    }
  }, [open, reset]);

  const canSubmit = terms.length > 0 && !isPending;

  const submit = () => {
    if (!canSubmit) return;
    const inputs: CreateWordInput[] = terms.map((term) => ({
      term,
      categoryId: categoryId || undefined,
    }));
    mutate(inputs);
  };

  const results = data ?? [];
  const added = results.filter((r) => r.status === "added").length;
  const exists = results.filter((r) => r.status === "exists").length;
  const failed = results.filter((r) => r.status === "error");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" className={triggerClassName}>
          {t("words.addMultiple")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto text-base sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl">{t("words.bulkTitle")}</DialogTitle>
          <DialogDescription className="text-base">
            {t("words.bulkDescription")}
          </DialogDescription>
        </DialogHeader>

        {data ? (
          <div className="space-y-4">
            <BulkSummary
              added={added}
              exists={exists}
              failed={failed}
              onDone={() => onOpenChange(false)}
            />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="bulk-words" className="text-base font-medium">
                {t("words.bulkLabel")}
              </label>
              <Textarea
                id="bulk-words"
                className="min-h-32 text-base"
                placeholder={t("words.bulkPlaceholder")}
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
              <p className="text-base text-muted-foreground">
                {t("words.bulkCount", { count: terms.length })}
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="bulk-category" className="text-base font-medium">
                {t("words.categoryOptionLabel")}
              </label>
              <select
                id="bulk-category"
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                className="h-12 w-full rounded-lg border border-input bg-background px-3 text-base shadow-xs"
              >
                <option value="">{t("words.noCategory")}</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button
                className="h-11 text-base"
                onClick={submit}
                disabled={!canSubmit}
              >
                {isPending
                  ? t("common.saving")
                  : t("words.bulkAdd", { count: terms.length })}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function BulkSummary({
  added,
  exists,
  failed,
  onDone,
}: {
  added: number;
  exists: number;
  failed: BulkWordResult[];
  onDone: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        {added > 0 && (
          <p className="text-base font-medium">
            {t("words.bulkAdded", { count: added })}
          </p>
        )}
        {exists > 0 && (
          <p className="text-base text-muted-foreground">
            {t("words.bulkSkipped", { count: exists })}
          </p>
        )}
        {failed.length > 0 && (
          <div className="space-y-1">
            <p className="text-base text-destructive">
              {t("words.bulkFailed", { count: failed.length })}
            </p>
            <ul className="list-inside list-disc text-base text-destructive">
              {failed.map((result) => (
                <li key={result.term}>
                  {result.term}
                  {result.message ? ` — ${result.message}` : ""}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="flex justify-end">
        <Button className="h-11 text-base" onClick={onDone}>
          {t("common.done")}
        </Button>
      </div>
    </div>
  );
}
