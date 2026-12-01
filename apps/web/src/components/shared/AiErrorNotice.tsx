import { Button } from "@/components/ui/button";
import type { ApiError } from "@/lib/api";

interface Notice {
  title: string;
  body: string;
  className: string;
}

const NOTICES: Record<string, Notice> = {
  AI_NOT_CONFIGURED: {
    title: "AI is not configured",
    body: "The server has no MISTRAL_API_KEY, so explanations cannot be generated yet. Everything already saved still works.",
    className: "border-border bg-secondary/60",
  },
  AI_QUOTA_EXCEEDED: {
    title: "Daily AI limit reached",
    body: "You have used today's free AI generations. Cached explanations remain available.",
    className: "border-border bg-secondary/60",
  },
  AI_FAILED: {
    title: "Could not generate the explanation",
    body: "The AI request failed and nothing was saved — you can try again.",
    className: "border-destructive/40 bg-destructive/10",
  },
  AI_UNKNOWN: {
    title: "Something went wrong",
    body: "The request could not be completed.",
    className: "border-border bg-muted",
  },
};

/**
 * Turns the API's AI error codes into something a person can act on, instead
 * of an empty screen.
 */
export function AiErrorNotice({
  error,
  onRetry,
}: {
  error?: ApiError | null;
  onRetry?: () => void;
}) {
  if (!error) return null;
  const notice = NOTICES[error.code ?? ""] ?? NOTICES.AI_UNKNOWN;

  return (
    <div
      className={`rounded-md border p-4 text-sm ${notice.className}`}
      role="status"
    >
      <p className="font-medium">{notice.title}</p>
      <p className="mt-1 text-muted-foreground">{notice.body}</p>
      {error.code && !NOTICES[error.code] && (
        <p className="mt-1 font-mono text-xs text-muted-foreground">
          {error.code}
        </p>
      )}
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
