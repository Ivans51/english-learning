import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { ChatDialog } from "./components/ChatDialog";
import { ChatFab } from "./components/ChatFab";
import { useChat } from "./hooks/useChat";

interface ChatContextValue {
  /** Open the chat modal. */
  openChat: () => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function useChatModal(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error("useChatModal must be used within a ChatProvider");
  }
  return ctx;
}

/**
 * Owns the chat conversation and renders the chat modal plus its floating
 * shortcut, so the tutor is reachable from any screen without a route.
 *
 * `children` is passed through untouched: streaming replies re-render the
 * provider, but React bails out of the identical children element, so the
 * current page does not re-render on every token.
 */
export function ChatProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const chat = useChat();

  const openChat = useCallback(() => setOpen(true), []);
  const value = useMemo(() => ({ openChat }), [openChat]);

  // Ctrl+K (or Cmd+K) opens the tutor from anywhere.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== "k"
      ) {
        return;
      }
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <ChatContext.Provider value={value}>
      {children}
      <ChatFab />
      <ChatDialog chat={chat} open={open} onOpenChange={setOpen} />
    </ChatContext.Provider>
  );
}
