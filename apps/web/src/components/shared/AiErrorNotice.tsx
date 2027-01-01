import { useTranslation } from "react-i18next";
import { ProviderRequiredState } from "@/components/shared/ProviderRequiredState";
import { Button } from "@/components/ui/button";
import type { ApiError } from "@/lib/api";

interface Notice {
  title: string;
  body: string;
  className: string;
}

const NOTICE_CLASS: Record<string, string> = {
  AI_FAILED: "border-destructive/40 bg-destructive/10",
  AI_UNKNOWN: "border-border bg-muted",
  RATE_LIMITED: "border-border bg-secondary/60",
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
  const { t } = useTranslation();
  if (!error) return null;

  const code = error.code ?? "";
  if (code === "NO_AI_PROVIDER") {
    return <ProviderRequiredState />;
  }

  const known = code in NOTICE_CLASS;
  const notice: Notice = {
    title: known ? t(`aiError.${code}.title`) : t("aiError.AI_UNKNOWN.title"),
    body: known ? t(`aiError.${code}.body`) : t("aiError.AI_UNKNOWN.body"),
    className: NOTICE_CLASS[code] ?? NOTICE_CLASS.AI_UNKNOWN,
  };

  return (
    <div
      className={`rounded-lg border p-4 text-base ${notice.className}`}
      role="status"
    >
      <p className="font-medium">{notice.title}</p>
      <p className="mt-1 text-muted-foreground">{notice.body}</p>
      {code && !known && (
        <p className="mt-1 font-mono text-sm text-muted-foreground">{code}</p>
      )}
      {onRetry && (
        <Button
          variant="outline"
          className="mt-3 h-11 px-4 text-base"
          onClick={onRetry}
        >
          {t("common.tryAgain")}
        </Button>
      )}
    </div>
  );
}
