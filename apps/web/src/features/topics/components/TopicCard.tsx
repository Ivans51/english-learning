import type { Topic } from "@english-learning/shared";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ApiError } from "@/lib/api";
import { useDeleteTopic } from "../hooks/useDeleteTopic";

/** List card: title only — the explanation is fetched on open. */
export function TopicCard({
  topic,
  onOpen,
}: {
  topic: Topic;
  onOpen: (slug: string) => void;
}) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const remove = useDeleteTopic();

  /** Closing the dialog also clears a stale error, so it never reappears. */
  const setDialog = (open: boolean) => {
    setConfirming(open);
    if (!open) remove.reset();
  };

  return (
    <Card className="flex h-full flex-col justify-between text-base">
      <CardHeader className="space-y-0">
        <CardTitle className="min-w-0 flex-1 truncate text-lg">
          {topic.title}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col justify-between gap-4">
        <div className="space-y-2">
          {topic.summary && (
            <p className="line-clamp-2 text-base text-muted-foreground">
              {topic.summary}
            </p>
          )}
          {!topic.contentAi && (
            <Badge variant="outline" className="text-sm">
              {t("topics.aiOnDemand")}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            className="h-12 flex-1 text-base"
            onClick={() => onOpen(topic.slug)}
          >
            {t("topics.open")}
          </Button>
          {topic.canDelete && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-12 w-12 shrink-0 text-muted-foreground hover:text-destructive"
              aria-label={t("topics.deleteAria", { title: topic.title })}
              onClick={() => setDialog(true)}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      </CardContent>

      <Dialog open={confirming} onOpenChange={setDialog}>
        <DialogContent className="text-base">
          <DialogHeader>
            <DialogTitle className="text-xl">
              {t("topics.deleteTitle")}
            </DialogTitle>
            <DialogDescription className="text-base">
              {t("topics.deleteDescription", { title: topic.title })}
            </DialogDescription>
          </DialogHeader>
          {remove.error && (
            <p className="text-base text-destructive" role="alert">
              {(remove.error as ApiError).message}
            </p>
          )}
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-12 text-base"
              onClick={() => setDialog(false)}
              disabled={remove.isPending}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-12 text-base"
              onClick={() =>
                remove.mutate(topic.slug, {
                  onSuccess: () => setDialog(false),
                })
              }
              disabled={remove.isPending}
            >
              {remove.isPending ? t("common.deleting") : t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
