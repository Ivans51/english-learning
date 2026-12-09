import type { Word } from "@english-learning/shared";
import { useTranslation } from "react-i18next";

/** AI-generated explanation body, shared by every surface that shows one. */
export function WordExplanationBlock({
  explanation,
}: {
  explanation: NonNullable<Word["aiExplanation"]>;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-5 border-t pt-5 text-base">
      <p>{explanation.definition}</p>
      <p className="text-muted-foreground italic">{explanation.partOfSpeech}</p>

      {explanation.examples.length > 0 && (
        <div className="space-y-4">
          <p className="font-medium">{t("words.examples")}</p>
          {explanation.examples.map((example, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static generated list with no stable id
            <div key={i} className="rounded-md bg-muted/50 p-3">
              <p>{example.en}</p>
              <p className="text-muted-foreground">{example.es}</p>
              {example.note && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {example.note}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {explanation.usageNotes.length > 0 && (
        <div>
          <p className="font-medium">{t("words.usage")}</p>
          <ul className="list-disc pl-5 text-muted-foreground">
            {explanation.usageNotes.map((note, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static generated list with no stable id
              <li key={i}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      {explanation.commonMistakes.length > 0 && (
        <div>
          <p className="font-medium text-destructive">
            {t("words.commonMistakes")}
          </p>
          <ul className="list-disc pl-5 text-muted-foreground">
            {explanation.commonMistakes.map((mistake, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static generated list with no stable id
              <li key={i}>{mistake}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
