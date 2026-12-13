import type { Category } from "@english-learning/shared";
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
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ApiError } from "@/lib/api";
import { useRegisterWord } from "../../words/hooks/useRegisterWord";

export interface TranslatedWordDraft {
  term: string;
  translation: string;
  phonetic: string | null;
  categoryName: string | null;
}

/** Local form schema: categoryId stays a plain string ("" = no category) so
 *  "No category" doesn't fail the UUID check. Converted to undefined on submit. */
const addTranslatedWordFormSchema = z.object({
  term: z.string().trim().min(1).max(80),
  translation: z.string().trim().max(200).optional(),
  phonetic: z.string().trim().max(120).optional(),
  categoryId: z.string(),
});

type AddTranslatedWordForm = z.infer<typeof addTranslatedWordFormSchema>;

export function AddTranslatedWordDialog({
  draft,
  categories,
  onClose,
}: {
  draft: TranslatedWordDraft | null;
  categories: Category[];
  onClose: (saved?: boolean) => void;
}) {
  const { t } = useTranslation();
  const registerMutation = useRegisterWord();
  const { register, reset, setValue, watch, handleSubmit, formState } =
    useForm<AddTranslatedWordForm>({
      resolver: zodResolver(addTranslatedWordFormSchema),
      defaultValues: {
        term: "",
        translation: "",
        phonetic: "",
        categoryId: "",
      },
    });
  const { errors } = formState;
  const categoryId = watch("categoryId");

  // Load the draft each time it opens; pick the category if the AI name
  // matches an existing one, otherwise leave it empty and show the hint.
  useEffect(() => {
    if (!draft) return;
    registerMutation.reset();
    reset({
      term: draft.term,
      translation: draft.translation,
      phonetic: draft.phonetic ?? "",
      categoryId: "",
    });
    const match = draft.categoryName
      ? categories.find(
          (c) =>
            c.name.trim().toLowerCase() === draft.categoryName?.toLowerCase(),
        )
      : undefined;
    if (match) setValue("categoryId", match.id);
  }, [draft, categories, reset, setValue, registerMutation.reset]);

  const suggestedNew =
    draft?.categoryName &&
    !categories.some(
      (c) => c.name.trim().toLowerCase() === draft.categoryName?.toLowerCase(),
    )
      ? draft.categoryName
      : null;

  const save = handleSubmit((values) => {
    registerMutation.mutate(
      {
        term: values.term.trim(),
        translation: values.translation?.trim() || undefined,
        phonetic: values.phonetic?.trim() || undefined,
        // "" ("No category") → undefined so the API schema sees an optional field.
        categoryId: values.categoryId.trim() || undefined,
      },
      { onSuccess: () => onClose(true) },
    );
  });

  const open = draft !== null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto text-base sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl">
            {t("translate.addTitle")}
          </DialogTitle>
          <DialogDescription className="text-base">
            {t("translate.addDescription")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={save} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="tr-term" className="text-base font-medium">
              {t("words.termLabel")}
            </label>
            <Input
              id="tr-term"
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
            <label htmlFor="tr-translation" className="text-base font-medium">
              {t("words.translationLabel")}
            </label>
            <Input
              id="tr-translation"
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
            <label htmlFor="tr-phonetic" className="text-base font-medium">
              {t("words.phoneticLabel")}
            </label>
            <Input
              id="tr-phonetic"
              className="h-12 text-base"
              placeholder="/ɡɪv ʌp/"
              {...register("phonetic")}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tr-category" className="text-base font-medium">
              {t("words.categoryOptionLabel")}
            </label>
            <select
              id="tr-category"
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
            {!categoryId && suggestedNew && (
              <p className="text-base text-muted-foreground">
                {t("translate.suggestedCategory", { name: suggestedNew })}
              </p>
            )}
            {errors.categoryId && (
              <p className="text-base text-destructive">
                {errors.categoryId.message}
              </p>
            )}
          </div>

          {registerMutation.error && (
            <p className="text-base text-destructive">
              {(registerMutation.error as ApiError).message}
            </p>
          )}

          <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="h-11 text-base"
              onClick={() => onClose()}
              disabled={registerMutation.isPending}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              className="h-11 text-base"
              disabled={registerMutation.isPending}
            >
              {registerMutation.isPending
                ? t("common.saving")
                : t("words.saveWord")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
