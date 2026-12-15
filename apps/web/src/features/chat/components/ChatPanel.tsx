import { useAuth } from "@clerk/react";
import type { ChatCorrection } from "@english-learning/shared";
import {
  ArrowRight,
  Briefcase,
  Lightbulb,
  Loader2,
  type LucideIcon,
  Plane,
  SendHorizontal,
  Sparkles,
  Utensils,
  Volume2,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { getRandomTopic } from "../chat.api";
import type { UiChatTurn, UseChat } from "../hooks/useChat";
import { useTutorSpeech } from "../hooks/useTutorSpeech";

/** One-tap conversation starters shown while the chat is still empty. */
const STARTERS: Array<{
  key: "food" | "travel" | "work";
  icon: LucideIcon;
  topic: string;
}> = [
  { key: "food", icon: Utensils, topic: "Food" },
  { key: "travel", icon: Plane, topic: "Travel" },
  { key: "work", icon: Briefcase, topic: "Work" },
];

/**
 * The tutor conversation: starter chips while the chat is empty, the message
 * log and the composer. State is owned by the caller (see `ChatProvider`) so
 * closing the modal does not lose the chat.
 *
 * The message log has no frame of its own: the bubbles sit directly on the
 * dialog surface (a bordered box inside the dialog read as a box within a box
 * and cost phones a scrollbar's worth of width).
 */
export function ChatPanel({
  chat,
  className,
}: {
  chat: UseChat;
  className?: string;
}) {
  const { t } = useTranslation();
  const { getToken } = useAuth();
  const { messages, isStreaming, error, topic, setTopic, send } = chat;

  const [input, setInput] = useState("");
  const [randomLoading, setRandomLoading] = useState(false);
  const [randomError, setRandomError] = useState<ApiError | null>(null);

  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const speech = useTutorSpeech();

  const started = messages.length > 0;
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  const canSend = input.trim().length > 0 && !isStreaming;

  // Keep the newest turn in view, and re-focus the composer once the reply
  // finishes (it is disabled while waiting, which drops focus).
  useEffect(() => {
    const el = listRef.current;
    if (el && messages.length > 0) el.scrollTop = el.scrollHeight;
    if (!isStreaming) inputRef.current?.focus();
  }, [messages, isStreaming]);

  const onSend = () => {
    const value = input;
    if (!canSend) return;
    setInput("");
    void send(value);
  };

  /** Fix the topic and open the conversation in a single tap. */
  const startWith = (nextTopic: string) => {
    setTopic(nextTopic);
    void send(`Let's talk about ${nextTopic}.`, nextTopic);
  };

  const onRandom = async () => {
    if (randomLoading || isStreaming) return;
    setRandomLoading(true);
    setRandomError(null);
    try {
      const result = await getRandomTopic(
        await getToken(),
        topic.trim() ? [topic.trim()] : [],
      );
      startWith(result.topic);
    } catch (err) {
      setRandomError(err as ApiError);
    } finally {
      setRandomLoading(false);
    }
  };

  return (
    <div className={cn("flex min-h-0 flex-col gap-3", className)}>
      {/* Topic + starters — only before the first message. */}
      {!started && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={t("chat.topicPlaceholder")}
              className="h-11 min-w-0 flex-1 text-base"
              maxLength={200}
              aria-label={t("chat.topicPlaceholder")}
            />
            {topic.trim() && (
              <Button
                variant="ghost"
                size="icon"
                className="size-11 shrink-0 text-muted-foreground"
                onClick={() => setTopic("")}
                aria-label={t("chat.clear")}
              >
                <X />
              </Button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {STARTERS.map(({ key, icon: Icon, topic: starterTopic }) => (
              <Button
                key={key}
                variant="outline"
                className="h-9 gap-1.5 rounded-full px-3 text-sm"
                onClick={() => startWith(starterTopic)}
                disabled={isStreaming}
              >
                <Icon className="size-4" />
                {t(`chat.starters.${key}`)}
              </Button>
            ))}
            <Button
              variant="outline"
              className="h-9 gap-1.5 rounded-full px-3 text-sm"
              onClick={() => void onRandom()}
              disabled={randomLoading || isStreaming}
              aria-busy={randomLoading}
            >
              {randomLoading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
              {t("chat.starters.random")}
            </Button>
          </div>
          {randomError && <AiErrorNotice error={randomError} />}
        </div>
      )}

      {/* Conversation */}
      <div
        ref={listRef}
        className="chat-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto px-0.5 py-1"
      >
        {!started ? (
          <div className="flex h-full items-center justify-center px-4">
            <p className="max-w-xs text-center text-sm text-muted-foreground">
              {t("chat.empty")}
            </p>
          </div>
        ) : (
          messages.map((turn, i) => (
            <Bubble
              // biome-ignore lint/suspicious/noArrayIndexKey: append-only chat log
              key={i}
              turn={turn}
              speaking={speech.speakingText === turn.content}
              onSpeak={() => void speech.speak(turn.content)}
            />
          ))
        )}
      </div>

      {error && (
        <AiErrorNotice
          error={error}
          onRetry={lastUser ? () => void send(lastUser.content) : undefined}
        />
      )}

      {/* Composer */}
      <div className="flex items-end gap-2">
        <Input
          ref={inputRef}
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onSend()}
          placeholder={t("chat.writePlaceholder")}
          disabled={isStreaming}
          className="h-11 text-base"
        />
        <Button
          className={cn(
            "size-11 shrink-0 rounded-xl",
            !canSend &&
              "bg-muted text-muted-foreground disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100",
          )}
          onClick={onSend}
          disabled={!canSend}
          aria-label={t("chat.send")}
          title={t("chat.send")}
        >
          <SendHorizontal className="size-5" />
        </Button>
      </div>
    </div>
  );
}

function Bubble({
  turn,
  speaking,
  onSpeak,
}: {
  turn: UiChatTurn;
  speaking: boolean;
  onSpeak: () => void;
}) {
  const { t } = useTranslation();
  const isUser = turn.role === "user";
  const pending = !isUser && turn.pending && !turn.content;

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3 py-2 text-base break-words text-primary-foreground">
          <p className="whitespace-pre-wrap">{turn.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] min-w-0 rounded-2xl rounded-bl-md bg-muted px-3 py-2 text-base">
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1">
            {pending ? (
              <TypingDots label={t("chat.typing")} />
            ) : (
              <p className="break-words whitespace-pre-wrap">{turn.content}</p>
            )}
          </div>
          {!pending && turn.content && (
            <Button
              variant="ghost"
              size="icon-xs"
              className="-mt-1 -mr-1 shrink-0 text-muted-foreground"
              onClick={onSpeak}
              aria-label={speaking ? t("chat.stopAudio") : t("chat.listen")}
              aria-busy={speaking}
            >
              {speaking ? <Loader2 className="animate-spin" /> : <Volume2 />}
            </Button>
          )}
        </div>
        {turn.correction && <CorrectionBlock correction={turn.correction} />}
      </div>
    </div>
  );
}

/**
 * The tutor's correction, kept inside its own bubble and visually secondary:
 * what the student wrote, struck through in soft red, the natural version in
 * green and the rule underneath in one short line.
 */
function CorrectionBlock({ correction }: { correction: ChatCorrection }) {
  return (
    <div className="mt-2 space-y-1 border-t border-foreground/10 pt-2">
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm break-words">
        <Lightbulb className="size-3.5 shrink-0 text-amber-500" aria-hidden />
        <span className="text-red-500/80 line-through decoration-red-400/70 dark:text-red-400/80">
          {correction.wrong}
        </span>
        <ArrowRight
          className="size-3.5 shrink-0 text-muted-foreground"
          aria-hidden
        />
        <span className="font-medium text-emerald-700 dark:text-emerald-400">
          {correction.better}
        </span>
      </p>
      {correction.tip && (
        <p className="text-sm text-muted-foreground">{correction.tip}</p>
      )}
    </div>
  );
}

/** Animated "typing…" placeholder while the tutor's turn is generated. */
function TypingDots({ label }: { label: string }): ReactNode {
  return (
    <span
      className="flex items-center gap-2 py-0.5 text-muted-foreground"
      role="status"
      aria-live="polite"
    >
      <span className="flex items-center gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="size-1.5 animate-bounce rounded-full bg-current motion-reduce:animate-none"
            style={{ animationDelay: `${i * 150}ms` }}
          />
        ))}
      </span>
      <span className="text-sm">{label}</span>
    </span>
  );
}
