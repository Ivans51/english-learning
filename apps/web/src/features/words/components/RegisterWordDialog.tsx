import {
  type Category,
  type CreateWordInput,
  createWordSchema,
} from "@english-learning/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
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

/**
 * "Registrar palabras": adds a word that belongs only to the signed-in student.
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
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateWordInput>({
    resolver: zodResolver(createWordSchema),
    defaultValues: { term: "", translation: "", phonetic: "" },
  });

  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  const submit = handleSubmit((input) => onSubmit(input));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>Add word</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Register a word</DialogTitle>
          <DialogDescription>
            It will be saved to your own list, visible only to you.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="word-term" className="text-sm font-medium">
              Word or expression
            </label>
            <Input id="word-term" placeholder="give up" {...register("term")} />
            {errors.term && (
              <p className="text-sm text-destructive">{errors.term.message}</p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="word-translation" className="text-sm font-medium">
              Translation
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
              Phonetic (optional)
            </label>
            <Input
              id="word-phonetic"
              placeholder="/ɡɪv ʌp/"
              {...register("phonetic")}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="word-category" className="text-sm font-medium">
              Category (optional)
            </label>
            <select
              id="word-category"
              {...register("categoryId")}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs"
            >
              <option value="">No category</option>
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
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : "Save word"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
