import { useAuth } from "@clerk/react";
import type { ChatMode } from "@english-learning/shared";
import { RotateCcw, Send, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getRandomTopic } from "@/features/chat/chat.api";
import { type UiChatTurn, useChat } from "@/features/chat/hooks/useChat";
import type { ApiError } from "@/lib/api";

const MODE_LABEL: Record<ChatMode, string> = {
  explanation: "Explicación",
  improvement: "Mejora",
  suggestion: "Sugerencia",
};

const MODE_CLASS: Record<ChatMode, string> = {
  explanation: "bg-primary/10 text-primary",
  improvement: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  suggestion: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
};

export default function ChatPage() {
  const { getToken } = useAuth();
  const { messages, isStreaming, error, send, reset } = useChat();

  const [topic, setTopic] = useState("");
  const [input, setInput] = useState("");
  const [randomLoading, setRandomLoading] = useState(false);
  const [randomError, setRandomError] = useState<ApiError | null>(null);

  const lastUser = [...messages].reverse().find((m) => m.role === "user");

  const onSend = () => {
    const value = input;
    if (!value.trim() || isStreaming) return;
    setInput("");
    void send(value, topic);
  };

  const onRandom = async () => {
    if (randomLoading) return;
    setRandomLoading(true);
    setRandomError(null);
    try {
      const result = await getRandomTopic(await getToken());
      setTopic(result.topic);
    } catch (err) {
      setRandomError(err as ApiError);
    } finally {
      setRandomLoading(false);
    }
  };

  return (
    <div className="flex h-[calc(100dvh-7.5rem)] flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Chat</h2>
          <p className="text-sm text-muted-foreground">
            Practica inglés con un tutor que explica, corrige o sugiere.
          </p>
        </div>
        {messages.length > 0 && (
          <Button variant="outline" size="sm" onClick={reset}>
            <RotateCcw />
            New chat
          </Button>
        )}
      </div>

      {/* Topic bar — type one or let the AI pick a random one. */}
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Topic (optional)…"
          className="h-9"
          maxLength={200}
        />
        <Button
          variant="outline"
          size="sm"
          onClick={() => void onRandom()}
          disabled={randomLoading}
          aria-busy={randomLoading}
        >
          <Sparkles />
          {randomLoading ? "Thinking…" : "Random"}
        </Button>
        {topic.trim() && (
          <Button variant="ghost" size="sm" onClick={() => setTopic("")}>
            <X />
            Clear
          </Button>
        )}
      </div>

      {randomError && <AiErrorNotice error={randomError} />}

      {/* Conversation */}
      <div className="flex-1 space-y-3 overflow-y-auto rounded-lg border bg-muted/20 p-3">
        {messages.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Escribe un mensaje en inglés o pide una explicación. Puedes fijar un
            tema arriba o dejar que el tutor lo elija.
          </p>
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
          onRetry={
            lastUser ? () => void send(lastUser.content, topic) : undefined
          }
        />
      )}

      {/* Composer */}
      <div className="flex gap-2">
        <Input
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onSend()}
          placeholder="Write in English…"
          disabled={isStreaming}
        />
        <Button onClick={onSend} disabled={isStreaming || !input.trim()}>
          <Send />
          Send
        </Button>
      </div>
    </div>
  );
}

function Bubble({ turn, streaming }: { turn: UiChatTurn; streaming: boolean }) {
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
            className={`mb-1 inline-block rounded px-1.5 py-0.5 text-xs font-medium ${MODE_CLASS[turn.mode]}`}
          >
            {MODE_LABEL[turn.mode]}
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
