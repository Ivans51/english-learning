import type { TopicContent } from "@english-learning/shared";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * The generated explanation, rendered as cards: rule → examples → mistakes.
 * This is exactly the shape `mistral-small-latest` is asked for, already
 * validated by Zod on the server before it was stored.
 */
export function TopicExplanation({ content }: { content: TopicContent }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4 text-base">
      <p className="text-lg">{content.summary}</p>

      {content.rules.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">{t("topics.rules")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="list-decimal space-y-2 pl-5 text-base">
              {content.rules.map((rule, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: static generated list with no stable id
                <li key={i}>{rule}</li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}

      {content.examples.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">{t("topics.examples")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {content.examples.map((example, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static generated list with no stable id
              <div key={i} className="rounded-md bg-muted/50 p-3 text-base">
                <p className="text-lg font-medium">{example.en}</p>
                <p className="text-muted-foreground">{example.es}</p>
                {example.note && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {example.note}
                  </p>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {content.commonMistakes.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg text-destructive">
              {t("topics.commonMistakes")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-2 pl-5 text-base text-muted-foreground">
              {content.commonMistakes.map((mistake, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: static generated list with no stable id
                <li key={i}>{mistake}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
