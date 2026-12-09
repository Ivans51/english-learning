import type { Category, UpdateWordInput, Word } from "@english-learning/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/**
 * The edit form keeps `categoryId` as a plain string ("No category" is ""),
 * unlike the API schema, which expects a UUID or null.
 */
const editWordFormSchema = z.object({
  term: z.string().trim().min(1).max(80),
  translation: z.string().trim().max(200),
  phonetic: z.string().trim().max(120),
  categoryId: z.string(),
});

type EditWordForm = z.infer<typeof editWordFormSchema>;

/** Edits a word the student registered themselves. */
export function EditWordDialog({
  word,
  open,
  onOpenChange,
  categories,
  onSubmit,
  isSubmitting,
  error,
}: {
  word: Word | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  onSubmit: (input: UpdateWordInput) => void;
  isSubmitting: boolean;
  error?: string | null;
}) {
  const { t } = useTranslation();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<EditWordForm>({
    resolver: zodResolver(editWordFormSchema),
    defaultValues: { term: "", translation: "", phonetic: "", categoryId: "" },
  });

  // Prefill from the word each time the dialog opens (or targets another one).
  useEffect(() => {
    if (open && word) {
      reset({
        term: word.term,
        translation: word.translation ?? "",
        phonetic: word.phonetic ?? "",
        categoryId: word.categoryId ?? "",
      });
    }
  }, [open, word, reset]);

  const submit = (values: EditWordForm) => {
    onSubmit({
      term: values.term.trim(),
      translation: values.translation.trim(),
      phonetic: values.phonetic.trim(),
      categoryId: values.categoryId || null,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto text-base sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl">{t("words.editTitle")}</DialogTitle>
          <DialogDescription className="text-base">
            {t("words.editDescription")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(submit)} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="edit-word-term" className="text-base font-medium">
              {t("words.termLabel")}
            </label>
            <Input
              id="edit-word-term"
              className="h-12 text-base"
              {...register("term")}
            />
            {errors.term && (
              <p className="text-base text-destructive">
                {errors.term.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="edit-word-translation"
              className="text-base font-medium"
            >
              {t("words.translationLabel")}
            </label>
            <Input
              id="edit-word-translation"
              className="h-12 text-base"
              {...register("translation")}
            />
            {errors.translation && (
              <p className="text-base text-destructive">
                {errors.translation.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="edit-word-phonetic"
              className="text-base font-medium"
            >
              {t("words.phoneticLabel")}
            </label>
            <Input
              id="edit-word-phonetic"
              className="h-12 text-base"
              {...register("phonetic")}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="edit-word-category"
              className="text-base font-medium"
            >
              {t("words.categoryOptionLabel")}
            </label>
            <select
              id="edit-word-category"
              {...register("categoryId")}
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

          {error && <p className="text-base text-destructive">{error}</p>}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11 text-base"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              className="h-11 text-base"
              disabled={isSubmitting}
            >
              {isSubmitting ? t("common.saving") : t("words.saveChanges")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
