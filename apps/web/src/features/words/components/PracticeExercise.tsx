import { useAuth } from "@clerk/react";
import type {
  ChatMessage,
  PracticeSentence,
  Word,
} from "@english-learning/shared";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation();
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
      setLocalError((err as ApiError).message ?? t("practice.loadError"));
    } finally {
      setLoadingSentence(false);
    }
  }, [word.id, getToken, t]);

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
      setLocalError((err as ApiError).message ?? t("practice.playError"));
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
        <p className="text-lg font-medium">{t("practice.title")}</p>
      </div>

      <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-base font-medium text-muted-foreground">
            {t("practice.exampleSentence")}
          </p>
          <Button
            variant="outline"
            className="h-11 shrink-0 text-base"
            onClick={play}
            disabled={playing || !sentence}
          >
            {playing ? t("practice.playing") : t("practice.listen")}
          </Button>
        </div>
        {loadingSentence ? (
          <p className="text-base text-muted-foreground">
            {t("practice.generating")}
          </p>
        ) : sentence ? (
          <>
            <p className="text-lg font-medium">{sentence.text}</p>
            <p className="text-base text-muted-foreground">
              {sentence.translation}
            </p>
          </>
        ) : (
          <p className="text-base text-destructive">
            {t("practice.sentenceError")}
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
          <p className="text-base text-muted-foreground">
            {t("practice.tutorTyping")}
          </p>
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
          <Badge variant="default" className="text-base">
            {t("practice.masteredContext")}
          </Badge>
          <Button className="ml-auto h-12 px-5 text-base" onClick={onDone}>
            {t("common.done")}
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-base font-medium">
            {t("practice.writeOwn", { term: word.term })}
          </p>
          <div className="flex gap-2">
            <Input
              className="h-12 text-base"
              autoFocus
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder={t("practice.writePlaceholder")}
            />
            <Button
              className="h-12 shrink-0 px-4 text-base"
              onClick={() => send()}
              disabled={chatMutation.isPending || !input.trim()}
            >
              {t("common.check")}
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
