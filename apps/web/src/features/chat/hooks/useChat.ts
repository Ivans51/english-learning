import { useAuth } from "@clerk/react";
import type { ChatCorrection, ChatTurn } from "@english-learning/shared";
import { useCallback, useRef, useState } from "react";
import type { ApiError } from "@/lib/api";
import { streamChat } from "../chat.api";

/** A local turn: the chat contract plus the tutor's correction, when it made one. */
export type UiChatTurn = ChatTurn & {
  correction?: ChatCorrection | null;
  /** True while the tutor's reply is still being generated. */
  pending?: boolean;
};

/**
 * What the model gets for a turn: the reply, plus a note when a correction was
 * already shown for it. Without the note the tutor has no memory of having
 * corrected that error, so it happily corrects the same earlier message again
 * on the next turn (the correction itself is UI-only metadata).
 */
function historyContent(turn: UiChatTurn): string {
  if (turn.role !== "assistant") return turn.content;
  const c = turn.correction;
  if (!c || !c.wrong.trim() || !c.better.trim()) return turn.content;
  return `${turn.content}\n(corrección ya explicada: "${c.wrong}" → "${c.better}")`;
}

const normalize = (s: string): string =>
  s.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * A correction is stale when it repeats the previous turn's fix AND the
 * fragment it quotes does not appear in the student's latest message at all:
 * the model re-applied an old fix instead of correcting something new.
 *
 * Presence in the latest message always wins — if the student made the same
 * mistake again, correcting it again is correct.
 */
export function isStaleCorrection(
  previous: ChatCorrection | null | undefined,
  next: ChatCorrection | null,
  latestUser: string,
): boolean {
  if (!next || !previous) return false;
  const sameFix =
    normalize(next.wrong) === normalize(previous.wrong) &&
    normalize(next.better) === normalize(previous.better);
  if (!sameFix) return false;
  return !normalize(latestUser).includes(normalize(next.wrong));
}

export interface UseChat {
  messages: UiChatTurn[];
  isStreaming: boolean;
  error: ApiError | null;
  /** Conversation topic, or "" to let the tutor choose. */
  topic: string;
  setTopic: (topic: string) => void;
  /**
   * Send a message. `topicOverride` lets a starter chip send with the topic it
   * just picked: the `topic` state is not readable until the next render.
   */
  send: (text: string, topicOverride?: string) => Promise<void>;
  reset: () => void;
}

/**
 * Session-only tutor chat. Messages live in memory (nothing is persisted); each
 * send asks the API for one JSON turn and fills the last bubble with the reply
 * and its correction. The topic lives here too, so closing the chat modal does
 * not drop it.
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
    async (text: string, topicOverride?: string) => {
      const trimmed = text.trim();
      if (!trimmed || isStreaming) return;

      setError(null);
      const history: ChatTurn[] = [
        ...messages.map((m) => ({ role: m.role, content: historyContent(m) })),
        { role: "user", content: trimmed },
      ];
      const payload = history.filter((m) => m.content.trim().length > 0);
      const activeTopic = topicOverride ?? topic;
      const previousCorrection = [...messages]
        .reverse()
        .find((m) => m.role === "assistant")?.correction;

      // Optimistic: show the user turn and an empty assistant bubble to fill.
      setMessages((prev) => [
        ...prev,
        { role: "user", content: trimmed },
        { role: "assistant", content: "", pending: true },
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
          { topic: activeTopic.trim() || undefined, messages: payload },
          await getToken(),
          {
            signal: controller.signal,
            onEvent: (event) => {
              if (event.type === "delta") {
                patchLastAssistant({ content: event.text, pending: false });
              } else if (event.type === "correction") {
                // The model sometimes re-applies the previous turn's fix to an
                // old message; drop it unless the same fragment is in what the
                // student just wrote.
                patchLastAssistant({
                  correction: isStaleCorrection(
                    previousCorrection,
                    event.correction,
                    trimmed,
                  )
                    ? null
                    : event.correction,
                });
              } else if (event.type === "error") {
                const err = new Error(event.code) as ApiError;
                err.status = 502;
                err.code = event.code;
                patchLastAssistant({ pending: false });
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
        // A turn that produced no text (error, abort) must not leave a spinner
        // behind: drop the empty bubble and clear the pending flag.
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role !== "assistant") return prev;
          if (!last.content.trim()) return prev.slice(0, -1);
          return last.pending
            ? [...prev.slice(0, -1), { ...last, pending: false }]
            : prev;
        });
      }
    },
    [messages, topic, isStreaming, getToken],
  );

  return { messages, isStreaming, error, topic, setTopic, send, reset };
}
