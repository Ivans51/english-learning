import { useAuth } from "@clerk/react";
import type { ChatMode, ChatTurn } from "@english-learning/shared";
import { useCallback, useRef, useState } from "react";
import type { ApiError } from "@/lib/api";
import { streamChat } from "../chat.api";

/** A local turn: the chat contract plus the mode badge for assistant replies. */
export type UiChatTurn = ChatTurn & { mode?: ChatMode };

export interface UseChat {
  messages: UiChatTurn[];
  isStreaming: boolean;
  error: ApiError | null;
  /** Conversation topic, or "" to let the tutor choose. */
  topic: string;
  setTopic: (topic: string) => void;
  send: (text: string) => Promise<void>;
  reset: () => void;
}

/**
 * Session-only tutor chat. Messages live in memory (nothing is persisted); each
 * send streams the assistant reply token-by-token into the last bubble. The
 * topic lives here too, so closing the chat modal does not drop it.
 */
export function useChat(): UseChat {
  const { getToken } = useAuth();
  const [messages, setMessages] = useState<UiChatTurn[]>([]);
  const [topic, setTopic] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setMessages([]);
    setTopic("");
    setError(null);
    setIsStreaming(false);
  }, []);

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isStreaming) return;

      setError(null);
      const history: ChatTurn[] = [
        ...messages.map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: trimmed },
      ];
      const payload = history.filter((m) => m.content.trim().length > 0);

      // Optimistic: show the user turn and an empty assistant bubble to fill.
      setMessages((prev) => [
        ...prev,
        { role: "user", content: trimmed },
        { role: "assistant", content: "" },
      ]);
      setIsStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;

      const patchLastAssistant = (patch: Partial<UiChatTurn>) => {
        setMessages((prev) => {
          if (prev.length === 0) return prev;
          const copy = prev.slice();
          const last = copy[copy.length - 1];
          if (last.role !== "assistant") return prev;
          copy[copy.length - 1] = { ...last, ...patch };
          return copy;
        });
      };

      try {
        await streamChat(
          { topic: topic.trim() || undefined, messages: payload },
          await getToken(),
          {
            signal: controller.signal,
            onEvent: (event) => {
              if (event.type === "mode") {
                patchLastAssistant({ mode: event.mode });
              } else if (event.type === "delta") {
                setMessages((prev) => {
                  if (prev.length === 0) return prev;
                  const copy = prev.slice();
                  const last = copy[copy.length - 1];
                  if (last.role !== "assistant") return prev;
                  copy[copy.length - 1] = {
                    ...last,
                    content: last.content + event.text,
                  };
                  return copy;
                });
              } else if (event.type === "error") {
                const err = new Error(event.code) as ApiError;
                err.status = 502;
                err.code = event.code;
                setError(err);
              }
            },
          },
        );
      } catch (err) {
        if ((err as Error)?.name !== "AbortError") {
          setError(err as ApiError);
        }
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
      }
    },
    [messages, topic, isStreaming, getToken],
  );

  return { messages, isStreaming, error, topic, setTopic, send, reset };
}
