import { useAuth } from "@clerk/react";
import {
  ArrowRightLeft,
  Check,
  Copy,
  Languages,
  Plus,
  Volume2,
  X,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCategories } from "@/features/categories/hooks/useCategories";
import { fetchSpeech } from "@/features/practice/practice.api";
import {
  AddTranslatedWordDialog,
  type TranslatedWordDraft,
} from "@/features/translate/components/AddTranslatedWordDialog";
import { useTranslate } from "@/features/translate/hooks/useTranslate";
import type { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

type Lang = "en" | "es";
type SourceChoice = "auto" | Lang;

const SOURCE_OPTIONS: SourceChoice[] = ["auto", "en", "es"];
const TARGET_OPTIONS: Lang[] = ["en", "es"];

interface LastTranslation {
  inputText: string;
  detectedSource: Lang;
  translations: string[];
  phonetic: string | null;
  category: string | null;
  partOfSpeech: string | null;
}

export default function TranslatePage() {
  const { t } = useTranslation();
  const { getToken } = useAuth();
  const [source, setSource] = useState<SourceChoice>("auto");
  const [target, setTarget] = useState<Lang>("es");
  const [text, setText] = useState("");
  const [result, setResult] = useState<LastTranslation | null>(null);
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [draft, setDraft] = useState<TranslatedWordDraft | null>(null);
  const [saved, setSaved] = useState(false);

  const translateMutation = useTranslate();
  const { data: categories = [] } = useCategories();

  const canTranslate = text.trim().length > 0 && !translateMutation.isPending;

  const runTranslate = () =>
    translateMutation.mutate(
      { text: text.trim(), source, target },
      {
        onSuccess: (res) => {
          setResult({
            inputText: text.trim(),
            detectedSource: res.detectedSource,
            translations: res.translations,
            phonetic: res.phonetic,
            category: res.category,
            partOfSpeech: res.partOfSpeech,
          });
          setCopied(false);
          setSaved(false);
        },
      },
    );

  const changeTarget = (next: Lang) => {
    setTarget(next);
    if (source === next) setSource(next === "en" ? "es" : "en");
  };

  const swap = () => {
    const nextTarget = target === "es" ? "en" : "es";
    setTarget(nextTarget);
    setSource(target);
    // Google Translate style: the previous translation becomes the new input.
    if (result) {
      setText(result.translations[0]);
      setResult(null);
    }
  };

  const copyResult = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.translations[0]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable; leave the text selectable.
    }
  };

  const playAudio = async (value: string, key: string) => {
    if (speaking) return;
    setSpeaking(key);
    setAudioError(null);
    try {
      const blob = await fetchSpeech(value, await getToken());
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => {
        setSpeaking(null);
        URL.revokeObjectURL(url);
      };
      audio.onerror = () => {
        setSpeaking(null);
        URL.revokeObjectURL(url);
      };
      await audio.play();
    } catch (err) {
      setSpeaking(null);
      setAudioError((err as ApiError).message ?? t("words.audioError"));
    }
  };

  const englishSide = result
    ? result.detectedSource === "en"
      ? result.inputText
      : result.translations[0]
    : null;
  const spanishSide = result
    ? result.detectedSource === "es"
      ? result.inputText
      : result.translations[0]
    : null;
  const canAdd =
    !!result &&
    !!englishSide &&
    englishSide.length <= 80 &&
    !!spanishSide &&
    spanishSide.length <= 200;

  const openAdd = () => {
    if (!result || !englishSide || !spanishSide) return;
    setDraft({
      term: englishSide,
      translation: spanishSide,
      phonetic: result.phonetic,
      categoryName: result.category,
    });
  };

  const hasError = translateMutation.isError;

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      <div className="space-y-1">
        <h2 className="text-3xl font-bold tracking-tight">
          {t("translate.title")}
        </h2>
        <p className="hidden text-base text-muted-foreground md:block">
          {t("translate.subtitle")}
        </p>
      </div>

      {/* Language bar: compact selects on phones, segmented pills from sm up */}
      <div className="flex items-center gap-1 rounded-full border bg-card p-1 sm:hidden">
        <Select
          value={source}
          onValueChange={(value) => setSource(value as SourceChoice)}
        >
          <SelectTrigger
            aria-label={t("translate.sourceAria")}
            className="h-10 min-w-0 flex-[1.35] rounded-full border-0 bg-transparent px-3 py-2 text-sm font-medium shadow-none focus-visible:ring-2"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SOURCE_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {t(`translate.lang.${option}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-10 shrink-0 rounded-full"
          onClick={swap}
          aria-label={t("translate.swap")}
        >
          <ArrowRightLeft className="size-5" />
        </Button>
        <Select
          value={target}
          onValueChange={(value) => changeTarget(value as Lang)}
        >
          <SelectTrigger
            aria-label={t("translate.targetAria")}
            className="h-10 min-w-0 flex-1 rounded-full border-0 bg-transparent px-3 py-2 text-sm font-medium shadow-none focus-visible:ring-2"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TARGET_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {t(`translate.lang.${option}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="hidden items-center gap-1 rounded-full border bg-card p-1 sm:flex">
        <fieldset className="m-0 flex min-w-0 flex-1 items-center gap-1 border-0 p-0">
          <legend className="sr-only">{t("translate.sourceAria")}</legend>
          {SOURCE_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setSource(option)}
              aria-pressed={source === option}
              className={cn(
                "flex-1 rounded-full px-2 py-2 text-sm font-medium whitespace-nowrap transition",
                source === option
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {t(`translate.lang.${option}`)}
            </button>
          ))}
        </fieldset>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-10 shrink-0 rounded-full"
          onClick={swap}
          aria-label={t("translate.swap")}
        >
          <ArrowRightLeft className="size-5" />
        </Button>
        <fieldset className="m-0 flex min-w-0 flex-1 items-center gap-1 border-0 p-0">
          <legend className="sr-only">{t("translate.targetAria")}</legend>
          {TARGET_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => changeTarget(option)}
              aria-pressed={target === option}
              className={cn(
                "flex-1 rounded-full px-2 py-2 text-sm font-medium whitespace-nowrap transition",
                target === option
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {t(`translate.lang.${option}`)}
            </button>
          ))}
        </fieldset>
      </div>

      {/* Input */}
      <div className="relative overflow-hidden rounded-2xl border bg-card">
        <Textarea
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Ctrl/Cmd + Enter translates without leaving the textarea
            // (plain Enter still inserts a new line).
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              if (canTranslate) runTranslate();
            }
          }}
          placeholder={t("translate.inputPlaceholder")}
          aria-label={t("translate.inputAria")}
          className="min-h-40 resize-none border-0 bg-transparent p-4 text-lg shadow-none focus-visible:ring-0"
          maxLength={5000}
        />
        {text && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute top-2 right-2 size-9 rounded-full"
            aria-label={t("translate.clear")}
            onClick={() => {
              setText("");
              setResult(null);
            }}
          >
            <X className="size-5" />
          </Button>
        )}
        <div className="flex items-center justify-between border-t px-4 py-3">
          <span className="flex items-baseline gap-3 text-sm text-muted-foreground">
            <span className="tabular-nums">{text.length} / 5000</span>
            <span className="hidden md:inline">
              {t("translate.keyboardHint")}
            </span>
          </span>
          <Button
            type="button"
            className="h-11 px-5 text-base"
            disabled={!canTranslate}
            onClick={runTranslate}
          >
            <Languages className="size-5" />
            {translateMutation.isPending
              ? t("translate.translating")
              : t("translate.translateButton")}
          </Button>
        </div>
      </div>

      {hasError && (
        <AiErrorNotice
          error={translateMutation.error as ApiError}
          onRetry={canTranslate ? runTranslate : undefined}
        />
      )}

      {/* Result */}
      {result && (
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
                onClick={() => void playAudio(result.translations[0], "result")}
              >
                <Volume2
                  className={cn(
                    "size-5",
                    speaking === "result" && "animate-pulse",
                  )}
                />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-10 rounded-full"
                aria-label={t("translate.copy")}
                onClick={() => void copyResult()}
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
              onClick={openAdd}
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
      )}

      {audioError && <p className="text-sm text-destructive">{audioError}</p>}

      <AddTranslatedWordDialog
        draft={draft}
        categories={categories}
        onClose={(didSave) => {
          if (didSave) setSaved(true);
          setDraft(null);
        }}
      />
    </div>
  );
}
