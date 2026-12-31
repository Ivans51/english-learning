import type { AnalyzerResponse } from "@english-learning/shared";
import { Languages } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";

export function AnalyzerResultCard({ result }: { result: AnalyzerResponse }) {
  const { t } = useTranslation();

  return (
    <section className="space-y-3 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
          <Languages className="size-4 text-primary/80" aria-hidden />
          {t("analyzer.detectedFrom", {
            lang: t(`analyzer.lang.${result.detectedSource}`),
          })}
        </span>
        {result.partOfSpeech && (
          <Badge variant="secondary">{result.partOfSpeech}</Badge>
        )}
      </div>

      <div className="space-y-1">
        {result.translations.map((translation) => (
          <p
            key={translation}
            className="text-2xl font-semibold tracking-tight"
          >
            {translation}
          </p>
        ))}
      </div>

      {result.phonetic && (
        <p className="font-mono text-base text-muted-foreground">
          {result.phonetic}
        </p>
      )}
    </section>
  );
}
