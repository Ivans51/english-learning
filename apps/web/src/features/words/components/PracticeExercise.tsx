import { useAuth } from "@clerk/react";
import type {
  ChatMessage,
  PracticeSentence,
  Word,
} from "@english-learning/shared";
import { useCallback, useEffect, useState } from "react";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ApiError } from "@/lib/api";
import { fetchSpeech } from "../../practice/practice.api";
import { usePracticeChat } from "../hooks/usePracticeChat";
import { getPracticeSentence } from "../words.api";

/**
 * Phase B — AI practice: a random example sentence that uses the word, then the
 * student writes their own sentence, which Mistral validates.
 */
export function PracticeExercise({
  word,
  onCredit,
  onDone,
}: {
  word: Word;
  onCredit: (ok: boolean) => void;
  onDone: () => void;
}) {
  const { getToken } = useAuth();
  const chatMutation = usePracticeChat();

  const [sentence, setSentence] = useState<PracticeSentence | null>(null);
  const [loadingSentence, setLoadingSentence] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [passed, setPassed] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const loadSentence = useCallback(async () => {
    setLoadingSentence(true);
    setLocalError(null);
    try {
      setSentence(await getPracticeSentence(word.id, await getToken()));
    } catch (err) {
      setLocalError((err as ApiError).message ?? "Could not load a sentence.");
    } finally {
      setLoadingSentence(false);
    }
  }, [word.id, getToken]);

  useEffect(() => {
    void loadSentence();
  }, [loadSentence]);

  const play = async () => {
    if (!sentence) return;
    setPlaying(true);
    setLocalError(null);
    try {
      const blob = await fetchSpeech(sentence.text, await getToken());
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => {
        setPlaying(false);
        URL.revokeObjectURL(url);
      };
      await audio.play();
    } catch (err) {
      setPlaying(false);
      setLocalError((err as ApiError).message ?? "Could not play the audio.");
    }
  };

  const send = async (override?: string) => {
    const trimmed = (override ?? input).trim();
    if (!trimmed || chatMutation.isPending || passed) return;
    setLocalError(null);
    const next: ChatMessage[] = [
      ...messages,
      { role: "user", content: trimmed },
    ];
    setMessages(next);
    setInput("");
    try {
      const res = await chatMutation.mutateAsync({
        wordId: word.id,
        messages: next,
      });
      setMessages([...next, { role: "assistant", content: res.reply }]);
      if (res.passedValidation) {
        setPassed(true);
        onCredit(true);
      }
    } catch {
      // error surfaced via chatMutation.error below
    }
  };

  const chatError = chatMutation.error as ApiError | null;

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-base font-medium">AI practice</p>
      </div>

      <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-muted-foreground">
            Oración de ejemplo
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={play}
            disabled={playing || !sentence}
          >
            {playing ? "Playing…" : "🔊 Escuchar"}
          </Button>
        </div>
        {loadingSentence ? (
          <p className="text-base text-muted-foreground">Generando…</p>
        ) : sentence ? (
          <>
            <p className="text-base font-medium">{sentence.text}</p>
            <p className="text-base text-muted-foreground">
              {sentence.translation}
            </p>
          </>
        ) : (
          <p className="text-base text-destructive">
            No se pudo generar la oración.
          </p>
        )}
      </div>

      <div className="min-h-24 flex-1 space-y-2 overflow-y-auto pr-1">
        {messages.map((m, i) => (
          <Bubble
            // biome-ignore lint/suspicious/noArrayIndexKey: append-only chat log
            key={i}
            sender={m.role}
            content={m.content}
          />
        ))}
        {chatMutation.isPending && (
          <p className="text-sm text-muted-foreground">Tutor is typing…</p>
        )}
      </div>

      {localError && <p className="text-base text-destructive">{localError}</p>}

      {chatError && (
        <AiErrorNotice
          error={chatError}
          onRetry={
            messages.length > 0
              ? () => send(messages[messages.length - 1]?.content ?? "")
              : undefined
          }
        />
      )}

      {passed ? (
        <div className="flex items-center gap-2">
          <Badge variant="default">✅ ¡Dominada en contexto!</Badge>
          <Button className="ml-auto" onClick={onDone}>
            Done
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-base font-medium">
            Escribe tu propia oración usando “{word.term}”.
          </p>
          <div className="flex gap-2">
            <Input
              className="text-base"
              autoFocus
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder="Write your sentence…"
            />
            <Button
              size="sm"
              onClick={() => send()}
              disabled={chatMutation.isPending || !input.trim()}
            >
              Check
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Bubble({
  sender,
  content,
}: {
  sender: "user" | "assistant";
  content: string;
}) {
  const isUser = sender === "user";
  return (
    <div
      className={`max-w-[85%] rounded-lg px-3 py-2 text-base ${
        isUser
          ? "ml-auto bg-primary text-primary-foreground"
          : "bg-muted text-foreground"
      }`}
    >
      {content}
    </div>
  );
}
