import { RotateCcw } from "lucide-react";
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
  const { messages } = chat;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-black/30 supports-backdrop-filter:backdrop-blur-md"
        className="flex h-[90dvh] w-full max-w-[calc(100%-1.5rem)] flex-col gap-0 p-0 text-base sm:h-[85dvh] sm:max-w-xl"
      >
        <DialogHeader className="flex-row items-start justify-between gap-3 border-b p-4 pr-12">
          <div className="min-w-0 space-y-0.5">
            <DialogTitle className="text-xl font-bold tracking-tight">
              {t("chat.title")}
            </DialogTitle>
            <DialogDescription className="text-sm">
              {t("chat.subtitle")}
            </DialogDescription>
          </div>
          {messages.length > 0 && (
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

        <ChatPanel chat={chat} className="min-h-0 flex-1 p-4" />
      </DialogContent>
    </Dialog>
  );
}
