import { useAuth } from "@clerk/react";
import {
  type Category,
  type CreateWordInput,
  createWordSchema,
  type WordExplanation,
} from "@english-learning/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ApiError } from "@/lib/api";
import { completeWord } from "../words.api";
import { WordExplanationBlock } from "./WordCard";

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
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  onSubmit: (input: CreateWordInput) => void;
  isSubmitting: boolean;
  error?: string | null;
}) {
  const { t } = useTranslation();
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<CreateWordInput>({
    resolver: zodResolver(createWordSchema),
    defaultValues: { term: "", translation: "", phonetic: "" },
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

  const submit = handleSubmit((input) => onSubmit(input));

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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>{t("words.addWord")}</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("words.registerTitle")}</DialogTitle>
          <DialogDescription>
            {t("words.registerDescription")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="word-term" className="text-sm font-medium">
              {t("words.termLabel")}
            </label>
            <Input
              id="word-term"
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
              <p className="text-sm text-destructive">{errors.term.message}</p>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void completeWithAI()}
                disabled={completing || noTerm}
              >
                {completing ? t("words.completing") : t("words.completeWithAI")}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void seeDetails()}
                disabled={completing || noTerm}
              >
                {t("words.seeDetails")}
              </Button>
            </div>
            {completeError && (
              <p className="pt-1 text-sm text-destructive">{completeError}</p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="word-translation" className="text-sm font-medium">
              {t("words.translationLabel")}
            </label>
            <Input
              id="word-translation"
              placeholder="rendirse"
              {...register("translation")}
            />
            {errors.translation && (
              <p className="text-sm text-destructive">
                {errors.translation.message}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="word-phonetic" className="text-sm font-medium">
              {t("words.phoneticLabel")}
            </label>
            <Input
              id="word-phonetic"
              placeholder="/ɡɪv ʌp/"
              {...register("phonetic")}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="word-category" className="text-sm font-medium">
              {t("words.categoryOptionLabel")}
            </label>
            <select
              id="word-category"
              {...register("categoryId")}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs"
            >
              <option value="">{t("words.noCategory")}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            {errors.categoryId && (
              <p className="text-sm text-destructive">
                {errors.categoryId.message}
              </p>
            )}
            {suggestedCategory && (
              <p className="text-sm text-muted-foreground">
                {t("words.suggestedCategory", { name: suggestedCategory })}
              </p>
            )}
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? t("common.saving") : t("words.saveWord")}
            </Button>
          </DialogFooter>
        </form>

        <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {termValue.trim() || t("words.wordDetails")}
              </DialogTitle>
              <DialogDescription>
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
