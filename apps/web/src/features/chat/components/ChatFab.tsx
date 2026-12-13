import { MessageCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { useChatModal } from "../ChatProvider";

/**
 * Shortcut for the chat modal. On phones it floats left, just above the bottom
 * navigation, within thumb reach; on desktop it floats left too, but steps
 * aside when the sidebar is expanded so it never covers the navigation.
 */
export function ChatFab() {
  const { t } = useTranslation();
  const { openChat } = useChatModal();
  const { state } = useSidebar();

  return (
    <Button
      type="button"
      size="icon"
      onClick={openChat}
      aria-label={t("chat.open")}
      aria-keyshortcuts="Control+K Meta+K"
      title={`${t("chat.title")} (Ctrl+K)`}
      className={cn(
        "fixed left-4 z-40 size-14 rounded-full shadow-lg transition-[left] duration-200 ease-linear",
        "bottom-[calc(5rem+env(safe-area-inset-bottom))]",
        "md:bottom-6",
        state === "expanded"
          ? "md:left-[calc(var(--sidebar-width,16rem)+1.5rem)]"
          : "md:left-6",
      )}
    >
      <MessageCircle className="size-6" />
    </Button>
  );
}
