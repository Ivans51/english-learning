import { MessageCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useChatModal } from "../ChatProvider";

/**
 * Phone shortcut for the chat modal. Replaces the old "Chat" tab: it floats
 * left, just above the bottom navigation, within thumb reach.
 */
export function ChatFab() {
  const { t } = useTranslation();
  const { openChat } = useChatModal();

  return (
    <Button
      type="button"
      size="icon"
      onClick={openChat}
      aria-label={t("chat.open")}
      aria-keyshortcuts="Control+K Meta+K"
      title={t("chat.title")}
      className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-4 z-40 size-14 rounded-full shadow-lg md:hidden"
    >
      <MessageCircle className="size-6" />
    </Button>
  );
}
