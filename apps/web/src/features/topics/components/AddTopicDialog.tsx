import {
  type GenerateTopicInput,
  generateTopicSchema,
} from "@english-learning/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { Sparkles } from "lucide-react";
import { useEffect } from "react";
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
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/**
 * Prompt for a new topic title, then draft it with AI on submit.
 * The dialog is controlled so the page can close it after a successful save.
 */
export function AddTopicDialog({
  open,
  onOpenChange,
  onSubmit,
  isSubmitting,
  error,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: GenerateTopicInput) => void;
  isSubmitting: boolean;
  error?: string | null;
}) {
  const { t } = useTranslation();
  const {
    register,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<GenerateTopicInput>({
    resolver: zodResolver(generateTopicSchema),
    defaultValues: { title: "" },
  });

  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto text-base sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl">{t("topics.addTitle")}</DialogTitle>
          <DialogDescription className="text-base">
            {t("topics.addDescription")}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit((values) =>
            onSubmit({ title: values.title.trim() }),
          )}
          className="space-y-3"
        >
          <div className="space-y-1.5">
            <label htmlFor="topic-title" className="text-base font-medium">
              {t("topics.titleAria")}
            </label>
            <Input
              id="topic-title"
              className="h-12 text-base"
              placeholder={t("topics.placeholder")}
              aria-label={t("topics.titleAria")}
              {...register("title")}
            />
            {(errors.title || error) && (
              <p className="pt-1 text-base text-destructive">
                {errors.title?.message ?? error}
              </p>
            )}
          </div>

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
              aria-busy={isSubmitting}
            >
              <Sparkles />
              {isSubmitting ? t("topics.generating") : t("topics.generate")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
