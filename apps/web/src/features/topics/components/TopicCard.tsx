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

/** List card: titles and level only — the explanation is fetched on open. */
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
    <Card className="flex h-full flex-col justify-between">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="min-w-0 flex-1 truncate text-base">
          {topic.title}
        </CardTitle>
        <div className="flex shrink-0 items-center gap-1">
          <Badge variant="secondary">{topic.level}</Badge>
          {topic.canDelete && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground hover:text-destructive"
              aria-label={t("topics.deleteAria", { title: topic.title })}
              onClick={() => setDialog(true)}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col justify-between gap-3">
        <div className="space-y-2">
          {topic.summary && (
            <p className="line-clamp-2 text-sm text-muted-foreground">
              {topic.summary}
            </p>
          )}
          {!topic.contentAi && (
            <Badge variant="outline">{t("topics.aiOnDemand")}</Badge>
          )}
        </div>
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={() => onOpen(topic.slug)}
        >
          {t("topics.open")}
        </Button>
      </CardContent>

      <Dialog open={confirming} onOpenChange={setDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("topics.deleteTitle")}</DialogTitle>
            <DialogDescription>
              {t("topics.deleteDescription", { title: topic.title })}
            </DialogDescription>
          </DialogHeader>
          {remove.error && (
            <p className="text-sm text-destructive" role="alert">
              {(remove.error as ApiError).message}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialog(false)}
              disabled={remove.isPending}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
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
