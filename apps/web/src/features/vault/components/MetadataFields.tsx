import type {
  LinguisticType,
  RequiredMetadataKey,
} from "@english-learning/shared";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  isMetadataFieldRequired,
  type MetadataDraft,
  metadataFieldsForType,
  metadataInputKind,
} from "../vault.helpers";

const fieldClass =
  "h-11 w-full rounded-lg border border-input bg-background px-3 text-base shadow-xs";

export function MetadataFields({
  type,
  draft,
  onChange,
  errors,
  idPrefix,
  disabled = false,
}: {
  type: LinguisticType;
  draft: MetadataDraft;
  onChange: (key: RequiredMetadataKey, value: string) => void;
  errors: RequiredMetadataKey[];
  idPrefix: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const fields = metadataFieldsForType(type);

  return (
    <div className="space-y-3">
      {fields.map((key) => {
        const id = `${idPrefix}-metadata-${key}`;
        const required = isMetadataFieldRequired(type, key);
        const kind = metadataInputKind(key);
        const hasError = errors.includes(key);
        const label = (
          <label htmlFor={id} className="text-base font-medium">
            {t(`metadata.fields.${key}`)}
            {required && (
              <span className="ml-1 text-destructive" aria-hidden>
                *
              </span>
            )}
          </label>
        );
        const value = draft[key] ?? "";

        return (
          <div key={key} className="space-y-1.5">
            {label}
            {kind === "boolean" ? (
              <select
                id={id}
                value={value}
                disabled={disabled}
                onChange={(event) => onChange(key, event.target.value)}
                className={fieldClass}
              >
                <option value="">{t("metadata.values.unset")}</option>
                <option value="true">{t("metadata.values.yes")}</option>
                <option value="false">{t("metadata.values.no")}</option>
              </select>
            ) : kind === "list" ? (
              <Input
                id={id}
                value={value}
                disabled={disabled}
                onChange={(event) => onChange(key, event.target.value)}
                placeholder={t("vault.form.componentsPlaceholder")}
                className="h-11 text-base"
              />
            ) : kind === "textarea" ? (
              <Textarea
                id={id}
                value={value}
                disabled={disabled}
                onChange={(event) => onChange(key, event.target.value)}
                rows={2}
                className={cn(
                  "min-h-20 text-base",
                  hasError && "border-destructive",
                )}
              />
            ) : (
              <Input
                id={id}
                value={value}
                disabled={disabled}
                onChange={(event) => onChange(key, event.target.value)}
                className={cn(
                  "h-11 text-base",
                  hasError && "border-destructive",
                )}
              />
            )}
            {kind === "list" && (
              <p className="text-xs text-muted-foreground">
                {t("vault.form.componentsHint")}
              </p>
            )}
            {hasError && (
              <p className="text-sm text-destructive">
                {t("vault.form.requiredField")}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
