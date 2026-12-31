import type { LinguisticMetadata } from "@english-learning/shared";
import { useTranslation } from "react-i18next";
import { metadataEntries } from "@/features/vault/vault.helpers";

function displayValue(
  value: string | boolean | string[],
  t: (key: string) => string,
): string {
  if (typeof value === "boolean") {
    return t(value ? "metadata.values.yes" : "metadata.values.no");
  }
  if (Array.isArray(value)) return value.join(", ");
  return value;
}

/** Localized key/value list of all non-empty metadata fields. */
export function MetadataList({ metadata }: { metadata: LinguisticMetadata }) {
  const { t } = useTranslation();
  const entries = metadataEntries(metadata);
  if (entries.length === 0) return null;

  return (
    <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {entries.map(({ key, value }) => (
        <div key={key} className="rounded-md bg-muted/50 px-3 py-2">
          <dt className="text-xs font-medium text-muted-foreground">
            {t(`metadata.fields.${key}`)}
          </dt>
          <dd className="mt-0.5 text-sm break-words text-foreground">
            {displayValue(value, t)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
