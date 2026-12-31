import { Check, Copy, Plus, Volume2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface LastTranslation {
  inputText: string;
  detectedSource: "en" | "es";
  translations: string[];
  phonetic: string | null;
  category: string | null;
  partOfSpeech: string | null;
}

/** Translation result panel with audio, copy and add-to-words actions. */
export function TranslateResultCard({
  result,
  speaking,
  onPlayAudio,
  copied,
  onCopy,
  saved,
  canAdd,
  onAdd,
}: {
  result: LastTranslation;
  speaking: string | null;
  onPlayAudio: () => void;
  copied: boolean;
  onCopy: () => void;
  saved: boolean;
  canAdd: boolean;
  onAdd: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-muted-foreground">
          {t("translate.detectedFrom", {
            lang: t(`translate.lang.${result.detectedSource}`),
          })}
        </span>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-10 rounded-full"
            aria-label={t("translate.listenAria")}
            disabled={speaking !== null}
            onClick={onPlayAudio}
          >
            <Volume2
              className={cn("size-5", speaking === "result" && "animate-pulse")}
            />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-10 rounded-full"
            aria-label={t("translate.copy")}
            onClick={onCopy}
          >
            {copied ? (
              <Check className="size-5 text-emerald-500" />
            ) : (
              <Copy className="size-5" />
            )}
          </Button>
        </div>
      </div>

      <p className="text-xl leading-relaxed font-medium break-words">
        {result.translations[0]}
      </p>

      {result.translations.length > 1 && (
        <div className="space-y-2 pt-2 border-t">
          <p className="text-sm font-medium text-muted-foreground">
            {t("translate.alternatives")}
          </p>
          <ul className="space-y-1">
            {result.translations.slice(1).map((alt, i) => (
              <li
                key={alt}
                className="flex items-center gap-2 text-base text-muted-foreground break-words"
              >
                <span className="text-xs font-mono text-muted-foreground/50">
                  {i + 2}.
                </span>
                {alt}
              </li>
            ))}
          </ul>
        </div>
      )}

      {(result.phonetic || result.partOfSpeech || result.category) && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {result.phonetic && <span>{result.phonetic}</span>}
          {result.partOfSpeech && <span>· {result.partOfSpeech}</span>}
          {result.category && (
            <Badge variant="outline">{result.category}</Badge>
          )}
        </div>
      )}

      {saved ? (
        <p className="text-base font-medium text-emerald-600">
          {t("translate.saved")}
        </p>
      ) : canAdd ? (
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full text-base sm:w-auto"
          onClick={onAdd}
        >
          <Plus className="size-5" />
          {t("translate.addToWords")}
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t("translate.tooLongToSave")}
        </p>
      )}
    </div>
  );
}
