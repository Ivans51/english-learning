import type { Word, WordExplanation } from "@english-learning/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Presentational word card: plain data and callbacks only, per the "dumb
 * screen" rule. The explanation block only appears once the server has one.
 */
export function WordCard({
  word,
  isExplaining,
  onExplain,
}: {
  word: Word;
  isExplaining?: boolean;
  onExplain?: (wordId: string) => void;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">{word.term}</CardTitle>
        <Badge variant={word.userId ? "outline" : "secondary"}>
          {word.category?.name ?? (word.userId ? "My word" : "Catalog")}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          {word.translation && <p>{word.translation}</p>}
          {word.phonetic && (
            <p className="text-sm text-muted-foreground">{word.phonetic}</p>
          )}
        </div>

        {word.aiExplanation ? (
          <WordExplanationBlock explanation={word.aiExplanation} />
        ) : (
          <Button
            variant="outline"
            size="sm"
            disabled={isExplaining}
            onClick={() => onExplain?.(word.id)}
          >
            {isExplaining ? "Explaining…" : "Explain with AI"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function WordExplanationBlock({
  explanation,
}: {
  explanation: WordExplanation;
}) {
  return (
    <div className="space-y-3 border-t pt-3 text-sm">
      <p>{explanation.definition}</p>
      <p className="text-muted-foreground italic">{explanation.partOfSpeech}</p>

      {explanation.examples.length > 0 && (
        <div className="space-y-2">
          <p className="font-medium">Examples</p>
          {explanation.examples.map((example, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static generated list with no stable id
            <div key={i} className="rounded-md bg-muted/50 p-2">
              <p>{example.en}</p>
              <p className="text-muted-foreground">{example.es}</p>
              {example.note && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {example.note}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {explanation.usageNotes.length > 0 && (
        <div>
          <p className="font-medium">Usage</p>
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
          <p className="font-medium text-destructive">Common mistakes</p>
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
