import type {
  ChatRequest,
  ChatStreamEvent,
  RandomTopicResponse,
} from "@english-learning/shared";
import { apiFetch } from "@/lib/api";

export interface StreamChatHandlers {
  onEvent: (event: ChatStreamEvent) => void;
  signal?: AbortSignal;
}

/**
 * POST /api/chat and consume the Server-Sent Events stream.
 *
 * The body is read incrementally so deltas render as they arrive. `apiFetch`
 * still runs first, so a pre-stream failure (401/503/429) throws an `ApiError`
 * the caller can surface with `AiErrorNotice`.
 */
export async function streamChat(
  input: ChatRequest,
  token: string | null,
  handlers: StreamChatHandlers,
): Promise<void> {
  const res = await apiFetch("/api/chat", token, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(input),
    signal: handlers.signal,
  });

  if (!res.body) throw new Error("The server returned no response body.");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const handleLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const data = trimmed.slice(5).trim();
    if (!data) return;
    try {
      handlers.onEvent(JSON.parse(data) as ChatStreamEvent);
    } catch {
      // Ignore malformed keep-alives / partial frames.
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newline = buffer.indexOf("\n");
    while (newline >= 0) {
      handleLine(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf("\n");
    }
  }
  if (buffer.trim()) handleLine(buffer);
}

/** POST /api/chat/random-topic — an AI-picked conversation starter. */
export async function getRandomTopic(
  token: string | null,
  exclude: string[] = [],
): Promise<RandomTopicResponse> {
  const res = await apiFetch("/api/chat/random-topic", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ exclude }),
  });
  return (await res.json()) as RandomTopicResponse;
}
