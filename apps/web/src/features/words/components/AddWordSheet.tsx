import { ListPlus, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export type AddWordMode = "single" | "bulk";

/**
 * Mobile action sheet opened by the FAB. It replaces the two header buttons
 * with a single "+" and lets the user pick one word or a whole batch.
 */
export function AddWordSheet({
  open,
  onOpenChange,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (mode: AddWordMode) => void;
}) {
  const { t } = useTranslation();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="gap-0 rounded-t-2xl px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:mx-auto sm:max-w-lg"
      >
        <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-muted-foreground/30" />
        <SheetHeader className="px-0 pt-4">
          <SheetTitle className="text-xl">{t("words.addMenuTitle")}</SheetTitle>
          <SheetDescription className="text-base">
            {t("words.addMenuDescription")}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-2 py-4">
          <button
            type="button"
            onClick={() => onSelect("single")}
            className="flex w-full items-center gap-3 rounded-lg border p-3 text-left transition active:bg-muted"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Plus className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-medium">
                {t("words.addSingleOption")}
              </span>
              <span className="block text-sm text-muted-foreground">
                {t("words.addSingleOptionDescription")}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelect("bulk")}
            className="flex w-full items-center gap-3 rounded-lg border p-3 text-left transition active:bg-muted"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted text-foreground">
              <ListPlus className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-medium">
                {t("words.addBulkOption")}
              </span>
              <span className="block text-sm text-muted-foreground">
                {t("words.addBulkOptionDescription")}
              </span>
            </span>
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
