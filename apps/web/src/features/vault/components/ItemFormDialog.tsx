import {
  type LearningItem,
  type LinguisticType,
  linguisticTypeSchema,
  type RequiredMetadataKey,
  type SaveLearningItemInput,
  saveLearningItemSchema,
  type UpdateLearningItemInput,
  updateLearningItemSchema,
} from "@english-learning/shared";
import { useEffect, useState } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  draftToMetadata,
  type MetadataDraft,
  metadataToDraft,
  missingRequiredMetadata,
} from "../vault.helpers";
import { MetadataFields } from "./MetadataFields";

type CommonProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isSubmitting: boolean;
  error?: string | null;
};

type AddProps = CommonProps & {
  mode: "create";
  onSubmit: (input: SaveLearningItemInput) => void;
};

type EditProps = CommonProps & {
  mode: "edit";
  item: LearningItem;
  onSubmit: (input: UpdateLearningItemInput) => void;
};

type ItemFormDialogProps = AddProps | EditProps;

const fieldClass =
  "h-11 w-full rounded-lg border border-input bg-background px-3 text-base shadow-xs";

export function ItemFormDialog(props: ItemFormDialogProps) {
  const { t } = useTranslation();
  const { open, onOpenChange, isSubmitting, error } = props;
  const item = props.mode === "edit" ? props.item : null;
  const itemId = item?.id ?? null;

  const [term, setTerm] = useState("");
  const [translation, setTranslation] = useState("");
  const [phonetic, setPhonetic] = useState("");
  const [type, setType] = useState<LinguisticType>("VOCAB");
  const [metadataDraft, setMetadataDraft] = useState<MetadataDraft>({});
  const [contextSentence, setContextSentence] = useState("");
  const [contextTranslation, setContextTranslation] = useState("");
  const [contextTargetSurface, setContextTargetSurface] = useState("");

  const [termError, setTermError] = useState(false);
  const [translationError, setTranslationError] = useState(false);
  const [metadataErrors, setMetadataErrors] = useState<RequiredMetadataKey[]>(
    [],
  );
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (props.mode === "edit" && item) {
      setTerm(item.term);
      setTranslation(item.translation);
      setPhonetic(item.phonetic ?? "");
      setType(item.type);
      setMetadataDraft(metadataToDraft(item.metadata));
    } else {
      setTerm("");
      setTranslation("");
      setPhonetic("");
      setType("VOCAB");
      setMetadataDraft({});
      setContextSentence("");
      setContextTranslation("");
      setContextTargetSurface("");
    }
    setTermError(false);
    setTranslationError(false);
    setMetadataErrors([]);
    setFormError(null);
  }, [open, props.mode, item]);

  const changeMetadata = (key: RequiredMetadataKey, value: string) => {
    setMetadataDraft((current) => ({ ...current, [key]: value }));
    setMetadataErrors((current) =>
      current.filter((itemKey) => itemKey !== key),
    );
    setFormError(null);
  };

  const submit = () => {
    setFormError(null);
    const missingTerm = term.trim().length === 0;
    const missingTranslation = translation.trim().length === 0;
    const missingMetadata = missingRequiredMetadata(type, metadataDraft);
    setTermError(missingTerm);
    setTranslationError(missingTranslation);
    setMetadataErrors(missingMetadata);
    if (missingTerm || missingTranslation || missingMetadata.length > 0) {
      return;
    }

    const metadata = draftToMetadata(metadataDraft);

    if (props.mode === "create") {
      const contextSentenceValue = contextSentence.trim();
      const payload: SaveLearningItemInput = {
        term: term.trim(),
        translation: translation.trim(),
        type,
        phonetic: phonetic.trim() || null,
        metadata,
        source: "manual",
        context: contextSentenceValue
          ? {
              sentence: contextSentenceValue,
              translation: contextTranslation.trim() || null,
              targetSurface: contextTargetSurface.trim() || term.trim(),
            }
          : undefined,
      };
      const parsed = saveLearningItemSchema.safeParse(payload);
      if (!parsed.success) {
        setFormError(
          parsed.error.issues[0]?.message ?? t("vault.form.invalid"),
        );
        return;
      }
      props.onSubmit(parsed.data);
      return;
    }

    const payload: UpdateLearningItemInput = {
      term: term.trim(),
      translation: translation.trim(),
      phonetic: phonetic.trim() || null,
      type,
      metadata,
    };
    const parsed = updateLearningItemSchema.safeParse(payload);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? t("vault.form.invalid"));
      return;
    }
    props.onSubmit(parsed.data);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto text-base sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl">
            {props.mode === "create"
              ? t("vault.addTitle")
              : t("vault.editTitle")}
          </DialogTitle>
          <DialogDescription className="text-base">
            {props.mode === "create"
              ? t("vault.addDescription")
              : t("vault.editDescription")}
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <div className="space-y-1.5">
            <label htmlFor="item-term" className="text-base font-medium">
              {t("vault.form.termLabel")}
            </label>
            <Input
              id="item-term"
              value={term}
              onChange={(event) => {
                setTerm(event.target.value);
                setTermError(false);
              }}
              maxLength={120}
              className={cn(
                "h-11 text-base",
                termError && "border-destructive",
              )}
            />
            {termError && (
              <p className="text-sm text-destructive">
                {t("vault.form.requiredField")}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="item-translation" className="text-base font-medium">
              {t("vault.form.translationLabel")}
            </label>
            <Input
              id="item-translation"
              value={translation}
              onChange={(event) => {
                setTranslation(event.target.value);
                setTranslationError(false);
              }}
              maxLength={300}
              className={cn(
                "h-11 text-base",
                translationError && "border-destructive",
              )}
            />
            {translationError && (
              <p className="text-sm text-destructive">
                {t("vault.form.requiredField")}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="item-type" className="text-base font-medium">
                {t("vault.form.typeLabel")}
              </label>
              <select
                id="item-type"
                value={type}
                onChange={(event) => {
                  setType(event.target.value as LinguisticType);
                  setMetadataErrors([]);
                  setFormError(null);
                }}
                className={fieldClass}
              >
                {linguisticTypeSchema.options.map((option) => (
                  <option key={option} value={option}>
                    {t(`linguistic.types.${option}`)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="item-phonetic" className="text-base font-medium">
                {t("vault.form.phoneticLabel")}
              </label>
              <Input
                id="item-phonetic"
                value={phonetic}
                onChange={(event) => setPhonetic(event.target.value)}
                maxLength={160}
                className="h-11 text-base"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border p-3">
            <h3 className="text-base font-semibold">
              {t("vault.form.metadataSection")}
            </h3>
            <MetadataFields
              type={type}
              draft={metadataDraft}
              onChange={changeMetadata}
              errors={metadataErrors}
              idPrefix={`${props.mode}-${itemId ?? "new"}`}
              disabled={isSubmitting}
            />
          </div>

          {props.mode === "create" && (
            <div className="space-y-3 rounded-xl border p-3">
              <h3 className="text-base font-semibold">
                {t("vault.form.contextSection")}
              </h3>
              <div className="space-y-1.5">
                <label
                  htmlFor="item-context-sentence"
                  className="text-base font-medium"
                >
                  {t("vault.form.contextSentenceLabel")}
                </label>
                <Textarea
                  id="item-context-sentence"
                  value={contextSentence}
                  onChange={(event) => setContextSentence(event.target.value)}
                  maxLength={500}
                  rows={2}
                  className="min-h-20 text-base"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="item-context-translation"
                  className="text-base font-medium"
                >
                  {t("vault.form.contextTranslationLabel")}
                </label>
                <Input
                  id="item-context-translation"
                  value={contextTranslation}
                  onChange={(event) =>
                    setContextTranslation(event.target.value)
                  }
                  maxLength={500}
                  className="h-11 text-base"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="item-context-surface"
                  className="text-base font-medium"
                >
                  {t("vault.form.contextTargetSurfaceLabel")}
                </label>
                <Input
                  id="item-context-surface"
                  value={contextTargetSurface}
                  onChange={(event) =>
                    setContextTargetSurface(event.target.value)
                  }
                  maxLength={120}
                  placeholder={term.trim() || undefined}
                  className="h-11 text-base"
                />
                <p className="text-xs text-muted-foreground">
                  {t("vault.form.contextTargetSurfaceHint")}
                </p>
              </div>
            </div>
          )}

          {(formError || error) && (
            <p className="text-sm text-destructive" role="alert">
              {formError ?? error}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-11 text-base"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              className="h-11 text-base"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? t("common.saving")
                : props.mode === "create"
                  ? t("vault.form.saveItem")
                  : t("vault.form.saveChanges")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
