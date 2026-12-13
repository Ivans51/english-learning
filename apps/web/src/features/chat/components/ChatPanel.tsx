import { useAuth } from "@clerk/react";
import type { ChatMode } from "@english-learning/shared";
import { Send, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { getRandomTopic } from "../chat.api";
import type { UiChatTurn, UseChat } from "../hooks/useChat";

const MODE_CLASS: Record<ChatMode, string> = {
  explanation: "bg-primary/10 text-primary",
  improvement: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  suggestion: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
};

/**
 * The tutor conversation: topic bar, message log and composer. State is owned
 * by the caller (see `ChatProvider`) so closing the modal does not lose the
 * chat.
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

  const lastUser = [...messages].reverse().find((m) => m.role === "user");

  // Keep the newest turn in view while it streams in, and re-focus the
  // composer once the reply finishes (it is disabled during streaming, which
  // drops focus).
  useEffect(() => {
    const el = listRef.current;
    if (el && messages.length > 0) el.scrollTop = el.scrollHeight;
    if (!isStreaming) inputRef.current?.focus();
  }, [messages, isStreaming]);

  const onSend = () => {
    const value = input;
    if (!value.trim() || isStreaming) return;
    setInput("");
    void send(value);
  };

  const onRandom = async () => {
    if (randomLoading) return;
    setRandomLoading(true);
    setRandomError(null);
    try {
      const result = await getRandomTopic(
        await getToken(),
        topic.trim() ? [topic.trim()] : [],
      );
      setTopic(result.topic);
    } catch (err) {
      setRandomError(err as ApiError);
    } finally {
      setRandomLoading(false);
    }
  };

  return (
    <div className={cn("flex min-h-0 flex-col gap-3", className)}>
      {/* Topic bar — type one or let the AI pick a random one. */}
      <div className="flex items-center gap-2">
        <Input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder={t("chat.topicPlaceholder")}
          className="h-11 min-w-0 flex-1 text-base"
          maxLength={200}
        />
        <Button
          variant="outline"
          className="h-11 shrink-0 text-base"
          onClick={() => void onRandom()}
          disabled={randomLoading}
          aria-busy={randomLoading}
        >
          <Sparkles />
          {randomLoading ? t("chat.thinking") : t("chat.random")}
        </Button>
        {topic.trim() && (
          <Button
            variant="ghost"
            className="h-11 shrink-0 text-base"
            onClick={() => setTopic("")}
          >
            <X />
            {t("chat.clear")}
          </Button>
        )}
      </div>

      {randomError && <AiErrorNotice error={randomError} />}

      {/* Conversation */}
      <div
        ref={listRef}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-lg border bg-muted/20 p-3"
      >
        {messages.length === 0 ? (
          <p className="text-base text-muted-foreground">{t("chat.empty")}</p>
        ) : (
          messages.map((turn, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: append-only chat log
            <Bubble key={i} turn={turn} streaming={isStreaming} />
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
      <div className="flex gap-2">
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
          className="h-11 shrink-0 px-4 text-base"
          onClick={onSend}
          disabled={isStreaming || !input.trim()}
        >
          <Send />
          {t("chat.send")}
        </Button>
      </div>
    </div>
  );
}

function Bubble({ turn, streaming }: { turn: UiChatTurn; streaming: boolean }) {
  const { t } = useTranslation();
  const isUser = turn.role === "user";
  const empty = turn.content.length === 0;

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-lg px-3 py-2 text-base ${
          isUser
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-foreground"
        }`}
      >
        {!isUser && turn.mode && (
          <span
            className={`mb-1 inline-block rounded px-2 py-0.5 text-sm font-medium ${MODE_CLASS[turn.mode]}`}
          >
            {t(`chat.modes.${turn.mode}`)}
          </span>
        )}
        {empty && streaming && !isUser ? (
          <span className="text-muted-foreground">…</span>
        ) : (
          <p className="whitespace-pre-wrap">{turn.content}</p>
        )}
      </div>
    </div>
  );
}
