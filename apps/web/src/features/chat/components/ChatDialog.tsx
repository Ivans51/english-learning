import { RotateCcw, Tag } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { UseChat } from "../hooks/useChat";
import { ChatPanel } from "./ChatPanel";

/**
 * The tutor chat as a modal instead of its own page. It stays a modal on every
 * screen size; the conversation itself is kept in `ChatProvider`, so closing
 * and reopening the dialog resumes where you left off.
 *
 * Once the conversation has started the header shrinks to the title, the
 * current topic and "New chat": the subtitle and the topic field only earn
 * their space before the first message.
 */
export function ChatDialog({
  chat,
  open,
  onOpenChange,
}: {
  chat: UseChat;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { messages, topic } = chat;
  const started = messages.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-black/30 supports-backdrop-filter:backdrop-blur-md"
        className="flex h-[90dvh] w-full max-w-[calc(100%-1.5rem)] flex-col gap-0 p-0 text-base sm:h-[85dvh] sm:max-w-xl"
      >
        <DialogHeader className="flex-row items-center justify-between gap-3 border-b px-4 py-3 pr-12">
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <DialogTitle className="text-lg font-bold tracking-tight">
                {t("chat.title")}
              </DialogTitle>
              {started && topic.trim() && (
                <span
                  className="flex min-w-0 items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground"
                  title={topic}
                >
                  <span className="sr-only">{t("chat.currentTopic")}: </span>
                  <Tag className="size-3 shrink-0" aria-hidden />
                  <span className="truncate">{topic}</span>
                </span>
              )}
            </div>
            {!started && (
              <DialogDescription className="mt-0.5 text-sm">
                {t("chat.subtitle")}
              </DialogDescription>
            )}
          </div>
          {started && (
            <Button
              variant="outline"
              className="h-9 shrink-0 px-3 text-sm"
              onClick={chat.reset}
            >
              <RotateCcw />
              {t("chat.newChat")}
            </Button>
          )}
        </DialogHeader>

        <ChatPanel
          chat={chat}
          className="min-h-0 flex-1 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
        />
      </DialogContent>
    </Dialog>
  );
}
