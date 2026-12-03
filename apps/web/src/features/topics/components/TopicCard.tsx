import type { Topic } from "@english-learning/shared";
import { Trash2 } from "lucide-react";
import { useState } from "react";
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
  const [confirming, setConfirming] = useState(false);
  const remove = useDeleteTopic();

  /** Closing the dialog also clears a stale error, so it never reappears. */
  const setDialog = (open: boolean) => {
    setConfirming(open);
    if (!open) remove.reset();
  };

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">{topic.title}</CardTitle>
        <div className="flex items-center gap-1">
          <Badge variant="secondary">{topic.level}</Badge>
          {topic.canDelete && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete ${topic.title}`}
              onClick={() => setDialog(true)}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {topic.summary && (
          <p className="text-sm text-muted-foreground">{topic.summary}</p>
        )}
        <p className="text-xs text-muted-foreground">
          {topic.contentAi
            ? "Explanation ready"
            : "Explanation generated the first time you open it"}
        </p>
        <button
          type="button"
          onClick={() => onOpen(topic.slug)}
          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Open topic →
        </button>
      </CardContent>

      <Dialog open={confirming} onOpenChange={setDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete topic?</DialogTitle>
            <DialogDescription>
              “{topic.title}” will be removed from your list. This cannot be
              undone.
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
              Cancel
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
              {remove.isPending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
