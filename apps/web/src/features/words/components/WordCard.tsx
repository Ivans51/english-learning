import { useAuth } from "@clerk/react";
import type { Word } from "@english-learning/shared";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { ApiError } from "@/lib/api";
import { fetchSpeech } from "../../practice/practice.api";

/**
 * Presentational word card: plain data and callbacks only, per the "dumb
 * screen" rule. The explanation block only appears once the server has one.
 */
export function WordCard({
  word,
  isExplaining,
  onExplain,
  onStudy,
  onPractice,
}: {
  word: Word;
  isExplaining?: boolean;
  onExplain?: (wordId: string) => void;
  onStudy?: (wordId: string) => void;
  onPractice?: (wordId: string) => void;
}) {
  const { getToken } = useAuth();
  const [speaking, setSpeaking] = useState(false);
  const [speakError, setSpeakError] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  // Set when the user clicks "Explain with AI" so the details dialog opens
  // automatically once the freshly generated explanation arrives. Words that
  // already had an explanation on load keep the dialog closed.
  const [autoOpenPending, setAutoOpenPending] = useState(false);
  const isGlobal = word.userId === null;

  useEffect(() => {
    if (autoOpenPending && word.aiExplanation) {
      setDetailsOpen(true);
      setAutoOpenPending(false);
    }
  }, [autoOpenPending, word.aiExplanation]);

  const explain = () => {
    setAutoOpenPending(true);
    onExplain?.(word.id);
  };

  const speak = async () => {
    setSpeaking(true);
    setSpeakError(null);
    try {
      const blob = await fetchSpeech(word.term, await getToken());
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => {
        setSpeaking(false);
        URL.revokeObjectURL(url);
      };
      await audio.play();
    } catch (err) {
      setSpeaking(false);
      setSpeakError((err as ApiError).message ?? "Could not play the audio.");
    }
  };

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">{word.term}</CardTitle>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {word.level && <Badge variant="outline">{word.level}</Badge>}
          <Badge variant={isGlobal ? "secondary" : "outline"}>
            {isGlobal ? "Catalog" : "Personal"}
          </Badge>
          <Button className="px-2" size="sm" onClick={() => onStudy?.(word.id)}>
            🎯 Validar conocimiento
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          {word.translation && <p>{word.translation}</p>}
          {word.phonetic && (
            <p className="text-sm text-muted-foreground">{word.phonetic}</p>
          )}
        </div>

        {word.progress && (
          <div className="flex flex-wrap gap-2 text-xs">
            {word.progress.isFavorite && (
              <Badge variant="default">Favorite</Badge>
            )}
            <Badge
              variant={
                word.progress.status === "mastered"
                  ? "default"
                  : word.progress.status === "learning"
                    ? "secondary"
                    : "outline"
              }
            >
              {word.progress.status}
              {word.progress.masteryScore > 0
                ? ` · ${word.progress.masteryScore}%`
                : ""}
            </Badge>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={speak}
            disabled={speaking}
          >
            {speaking ? "Speaking…" : "🔊 Listen"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPractice?.(word.id)}
          >
            🤖 AI practice
          </Button>
          {!word.aiExplanation && (
            <Button
              variant="outline"
              size="sm"
              disabled={isExplaining}
              onClick={explain}
            >
              {isExplaining ? "Explaining…" : "Explain with AI"}
            </Button>
          )}
          {word.aiExplanation && (
            <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                  Details
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle>{word.term}</DialogTitle>
                </DialogHeader>
                <WordExplanationBlock explanation={word.aiExplanation} />
              </DialogContent>
            </Dialog>
          )}
        </div>
        {speakError && <p className="text-xs text-destructive">{speakError}</p>}
      </CardContent>
    </Card>
  );
}

export function WordExplanationBlock({
  explanation,
}: {
  explanation: NonNullable<Word["aiExplanation"]>;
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
