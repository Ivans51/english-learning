import type {
  LinguisticMetadata,
  LinguisticType,
  RequiredMetadataKey,
} from "@english-learning/shared";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  type MetadataEntry,
  summarizeMetadata,
} from "@/features/vault/vault.helpers";

const HIGHLIGHT_LABEL_KEYS: Partial<Record<RequiredMetadataKey, string>> = {
  literalMeaning: "metadata.highlights.literal",
  figurativeMeaning: "metadata.highlights.figurative",
  trapMeaning: "metadata.highlights.looksLike",
  actualMeaning: "metadata.highlights.actuallyMeans",
  fullForm: "metadata.highlights.fullForm",
};

function displayValue(
  entry: MetadataEntry,
  t: (key: string) => string,
): string {
  const { key, value } = entry;
  if (typeof value === "boolean") {
    if (key === "separable") {
      return t(
        value ? "metadata.values.separable" : "metadata.values.inseparable",
      );
    }
    return t(value ? "metadata.values.yes" : "metadata.values.no");
  }
  if (Array.isArray(value)) return value.join(" + ");
  return value;
}

function fieldLabel(key: RequiredMetadataKey, t: (key: string) => string) {
  return t(`metadata.fields.${key}`);
}

/** Type-aware, compact metadata summary: inline chips, emphasized lines, notes toggle. */
export function MetadataList({
  type,
  metadata,
}: {
  type: LinguisticType;
  metadata: LinguisticMetadata;
}) {
  const { t } = useTranslation();
  const { highlights, inline, extras } = summarizeMetadata(type, metadata);
  if (highlights.length === 0 && inline.length === 0 && extras.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      {highlights.length > 0 && (
        <dl className="space-y-1.5 text-sm">
          {highlights.map((entry) => (
            <div key={entry.key} className="flex flex-wrap gap-x-2 gap-y-0.5">
              <dt className="shrink-0 text-muted-foreground">
                {t(
                  HIGHLIGHT_LABEL_KEYS[entry.key] ??
                    `metadata.fields.${entry.key}`,
                )}
                :
              </dt>
              <dd className="min-w-0 flex-1 break-words text-foreground">
                {displayValue(entry, t)}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {inline.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          {inline.map((entry) => (
            <span
              key={entry.key}
              className="inline-flex max-w-full items-baseline gap-1 rounded-md bg-muted/60 px-2 py-0.5 text-xs"
            >
              {entry.key === "separable" && typeof entry.value === "boolean" ? (
                <span className="font-medium text-foreground">
                  {displayValue(entry, t)}
                </span>
              ) : (
                <>
                  <span className="shrink-0 text-muted-foreground">
                    {fieldLabel(entry.key, t)}:
                  </span>
                  <span className="min-w-0 break-words text-foreground">
                    {displayValue(entry, t)}
                  </span>
                </>
              )}
            </span>
          ))}
        </div>
      )}

      {extras.length > 0 && (
        <details className="group">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
            <ChevronRight
              className="size-3.5 transition-transform group-open:rotate-90"
              aria-hidden
            />
            {t("metadata.summary.more")}
          </summary>
          <dl className="mt-2 space-y-1.5 rounded-lg bg-muted/40 px-3 py-2 text-sm">
            {extras.map((entry) => (
              <div key={entry.key} className="flex flex-wrap gap-x-2 gap-y-0.5">
                <dt className="shrink-0 text-muted-foreground">
                  {fieldLabel(entry.key, t)}:
                </dt>
                <dd className="min-w-0 flex-1 break-words text-foreground">
                  {displayValue(entry, t)}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </div>
  );
}
