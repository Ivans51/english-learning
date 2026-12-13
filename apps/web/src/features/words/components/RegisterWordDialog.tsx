import { useAuth } from "@clerk/react";
import type {
  Category,
  CreateWordInput,
  WordExplanation,
} from "@english-learning/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ApiError } from "@/lib/api";
import { completeWord } from "../words.api";
import { WordExplanationBlock } from "./WordExplanationBlock";

/**
 * Local form schema: `categoryId` stays a plain string ("" = no category) so
 * leaving it empty doesn't fail the API schema's UUID check. It is converted
 * to `undefined` on submit (same pattern as EditWordDialog).
 */
const registerWordFormSchema = z.object({
  term: z.string().trim().min(1).max(80),
  translation: z.string().trim().max(200).optional(),
  phonetic: z.string().trim().max(120).optional(),
  categoryId: z.string(),
});

type RegisterWordForm = z.infer<typeof registerWordFormSchema>;

/**
 * "Registrar palabras": adds a word that belongs to the signed-in student.
 * The dialog is controlled so the page can close it after a successful save.
 */
export function RegisterWordDialog({
  open,
  onOpenChange,
  categories,
  onSubmit,
  isSubmitting,
  error,
  triggerClassName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  onSubmit: (input: CreateWordInput) => void;
  isSubmitting: boolean;
  error?: string | null;
  triggerClassName?: string;
}) {
  const { t } = useTranslation();
  const {
    register,
    reset,
    setValue,
    getValues,
    watch,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterWordForm>({
    resolver: zodResolver(registerWordFormSchema),
    defaultValues: { term: "", translation: "", phonetic: "", categoryId: "" },
  });
  const { getToken } = useAuth();
  const [completing, setCompleting] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<WordExplanation | null>(null);
  /** The term `explanation` was generated for, so we never show a stale one. */
  const [explanationTerm, setExplanationTerm] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [suggestedCategory, setSuggestedCategory] = useState<string | null>(
    null,
  );
  const termValue = watch("term") ?? "";
  const noTerm = !termValue.trim();

  useEffect(() => {
    if (!open) {
      reset();
      setCompleteError(null);
      setExplanation(null);
      setExplanationTerm(null);
      setSuggestedCategory(null);
    }
  }, [open, reset]);

  // Editing the term invalidates the cached AI result for the previous term.
  useEffect(() => {
    const term = termValue.trim();
    if (explanationTerm && term !== explanationTerm) {
      setExplanation(null);
      setExplanationTerm(null);
      setDetailsOpen(false);
    }
  }, [termValue, explanationTerm]);

  const completeWithAI = async (): Promise<WordExplanation | null> => {
    const term = getValues("term").trim();
    if (!term || completing) return null;
    setCompleting(true);
    setCompleteError(null);
    try {
      const res = await completeWord(
        term,
        categories.map((c) => c.name),
        await getToken(),
      );
      if (res.translation) setValue("translation", res.translation);
      if (res.phonetic) setValue("phonetic", res.phonetic);
      setExplanation(res.explanation);
      setExplanationTerm(term);
      // Auto-select the category if the AI picked an existing one; otherwise
      // surface the new name as a suggestion.
      const match = categories.find(
        (c) => c.name.toLowerCase() === res.category.trim().toLowerCase(),
      );
      if (match) {
        setValue("categoryId", match.id);
        setSuggestedCategory(null);
      } else {
        setSuggestedCategory(res.category.trim() || null);
      }
      return res.explanation;
    } catch (err) {
      setCompleteError((err as ApiError).message ?? t("words.completeError"));
      return null;
    } finally {
      setCompleting(false);
    }
  };

  const seeDetails = async () => {
    const term = termValue.trim();
    if (!term) return;
    // Only reuse the cached explanation if it belongs to the current term.
    const cached = explanation && explanationTerm === term ? explanation : null;
    const exp = cached ?? (await completeWithAI());
    if (exp) setDetailsOpen(true);
  };

  /**
   * "Guardar" is the only action that submits: "Completar con IA" just fills
   * the fields so the student can review and adjust them first.
   */
  const save = handleSubmit((values) => {
    onSubmit({
      term: values.term.trim(),
      translation: values.translation?.trim() || undefined,
      phonetic: values.phonetic?.trim() || undefined,
      // "" ("No category") → undefined so the API schema sees an optional field.
      categoryId: values.categoryId.trim() || undefined,
    });
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button className={triggerClassName}>{t("words.addWord")}</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto text-base sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl">
            {t("words.registerTitle")}
          </DialogTitle>
          <DialogDescription className="text-base">
            {t("words.registerDescription")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={save} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="word-term" className="text-base font-medium">
              {t("words.termLabel")}
            </label>
            <Input
              id="word-term"
              className="h-12 text-base"
              placeholder="give up"
              {...register("term")}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (!completing && !noTerm) void completeWithAI();
                }
              }}
            />
            {errors.term && (
              <p className="text-base text-destructive">
                {errors.term.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="word-translation" className="text-base font-medium">
              {t("words.translationLabel")}
            </label>
            <Input
              id="word-translation"
              className="h-12 text-base"
              placeholder="rendirse"
              {...register("translation")}
            />
            {errors.translation && (
              <p className="text-base text-destructive">
                {errors.translation.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="word-phonetic" className="text-base font-medium">
              {t("words.phoneticLabel")}
            </label>
            <Input
              id="word-phonetic"
              className="h-12 text-base"
              placeholder="/ɡɪv ʌp/"
              {...register("phonetic")}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="word-category" className="text-base font-medium">
              {t("words.categoryOptionLabel")}
            </label>
            <select
              id="word-category"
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
            {errors.categoryId && (
              <p className="text-base text-destructive">
                {errors.categoryId.message}
              </p>
            )}
            {suggestedCategory && (
              <p className="text-base text-muted-foreground">
                {t("words.suggestedCategory", { name: suggestedCategory })}
              </p>
            )}
          </div>

          {error && <p className="text-base text-destructive">{error}</p>}

          {completeError && (
            <p className="text-base text-destructive">{completeError}</p>
          )}

          {/* Actions live at the bottom of the dialog, after every field.
              Only "Save" submits; "Complete with AI" just fills the fields. */}
          <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="h-11 text-base"
              onClick={() => void seeDetails()}
              disabled={completing || noTerm}
            >
              {t("words.seeDetails")}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 text-base"
              onClick={() => void completeWithAI()}
              disabled={completing || noTerm}
            >
              {completing ? t("words.completing") : t("words.completeWithAI")}
            </Button>
            <Button
              type="submit"
              className="h-11 text-base"
              disabled={completing || isSubmitting || noTerm}
            >
              {isSubmitting ? t("common.saving") : t("words.saveWord")}
            </Button>
          </div>
        </form>

        <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
          <DialogContent className="max-h-[90vh] overflow-y-auto text-base sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="text-xl">
                {termValue.trim() || t("words.wordDetails")}
              </DialogTitle>
              <DialogDescription className="text-base">
                {t("words.wordDetailsDescription")}
              </DialogDescription>
            </DialogHeader>
            {explanation && <WordExplanationBlock explanation={explanation} />}
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}
