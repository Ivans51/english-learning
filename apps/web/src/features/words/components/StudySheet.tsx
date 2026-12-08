import { useAuth } from "@clerk/react";
import type {
  CheckType,
  CheckWritingResponse,
  PracticeSentence,
  Word,
} from "@english-learning/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { ApiError } from "@/lib/api";
import {
  checkMeaning,
  checkSpeech,
  checkWriting,
  fetchSpeech,
} from "../../practice/practice.api";
import { useCheckWord } from "../hooks/useCheckWord";
import { getPracticeSentence, setProgress } from "../words.api";

/**
 * Guided "Validar conocimiento" panel for one word (PER-107).
 *
 * Phase A runs four quick checks (listening, meaning, writing, speaking) — audio
 * and voice use Cloudflare (Aura 2 TTS + Whisper STT). Phase B is the AI step: a
 * random example sentence that uses the word, then the student writes their own
 * sentence, which Mistral validates. The panel is controlled by the page.
 */
export function StudySheet({
  words,
  open,
  onOpenChange,
}: {
  words: Word[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [index, setIndex] = useState(0);
  // Reset to the first word whenever the study session (re)opens.
  const [wasOpen, setWasOpen] = useState(open);
  useEffect(() => {
    if (open && !wasOpen) {
      setIndex(0);
    }
    setWasOpen(open);
  }, [open, wasOpen]);

  // When advancing to the next word the dialog stays open, so onOpenAutoFocus
  // doesn't re-fire. Refocus the first input so the next check is reachable
  // (keyboard appears on mobile, etc.).
  const contentRef = useRef<HTMLDivElement>(null);
  const prevOpen = useRef(open);
  const prevIndex = useRef(index);
  useEffect(() => {
    const shouldFocus =
      open !== prevOpen.current || index !== prevIndex.current;
    prevOpen.current = open;
    prevIndex.current = index;
    if (!shouldFocus) return;
    void (async () => {
      // Let Radix finish committing the new step before focusing.
      await new Promise((r) => setTimeout(r, 0));
      const input = contentRef.current?.querySelector("textarea, input") as
        | HTMLInputElement
        | HTMLTextAreaElement
        | null;
      input?.focus();
    });
  }, [open, index]);

  const word = words[index];
  // True when `index` is the last word: the result's action closes the
  // dialog instead of advancing to a next word.
  const isLast = index === words.length - 1;

  // When advancing to the next word the dialog stays open; only close the
  // panel after the last word.
  const onWordDone = () => {
    if (isLast) {
      onOpenChange(false);
    } else {
      setIndex((i) => i + 1);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={contentRef}
        overlayClassName="bg-black/30 supports-backdrop-filter:backdrop-blur-md"
        className="flex max-h-[92dvh] w-full flex-col gap-0 p-0 text-base sm:max-w-lg"
        onOpenAutoFocus={(e) => {
          // Keep focus in the step's input instead of Radix's default (close
          // button). autoFocus handles later step transitions.
          e.preventDefault();
          (e.currentTarget as HTMLElement)
            .querySelector<HTMLInputElement | HTMLTextAreaElement>(
              "textarea, input",
            )
            ?.focus();
        }}
      >
        {word && (
          <StudyBody
            key={word.id}
            word={word}
            step={index + 1}
            total={words.length}
            isLast={isLast}
            onDone={onWordDone}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function StudyBody({
  word,
  step,
  total,
  isLast,
  onDone,
}: {
  word: Word;
  step: number;
  total: number;
  isLast: boolean;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<"challenges" | "result">("challenges");
  const [passed, setPassed] = useState<Set<CheckType>>(new Set());
  const checkMutation = useCheckWord();

  const credit = (check: CheckType, ok: boolean) => {
    if (!ok) return;
    setPassed((prev) => {
      if (prev.has(check)) return prev;
      const next = new Set(prev);
      next.add(check);
      return next;
    });
    checkMutation.mutate({ wordId: word.id, input: { check, passed: true } });
  };

  // Percentage over the flow checks (context tracked separately, only this
  // session). Meaning is skipped when the word has no translation, so the
  // denominator matches how many checks are actually offered.
  // Using local `passed` so the header reflects this attempt, not historical DB state.
  const flowChecks = [...passed].filter((c) => c !== "context");
  const totalChecks = word.translation ? 4 : 3;
  const score = Math.round((flowChecks.length / totalChecks) * 100);

  return (
    <>
      <DialogHeader className="gap-2 border-b p-4">
        <DialogTitle className="flex items-center gap-2 text-2xl">
          <span>{word.term}</span>
        </DialogTitle>
        <DialogDescription className="flex flex-wrap items-center gap-2 text-base">
          <span>{t("study.wordOf", { current: step, total })}</span>
          <span>{t("study.mastery")}</span>
          <Badge
            variant={score >= 100 ? "default" : "secondary"}
            className="text-sm"
          >
            {score}%
          </Badge>
          <span className="text-base">
            {t("study.checks", {
              done: flowChecks.length,
              total: totalChecks,
            })}
          </span>
        </DialogDescription>
      </DialogHeader>

      <div className="h-[60dvh] p-4">
        {phase === "challenges" ? (
          <Challenges
            word={word}
            passed={passed}
            onCredit={credit}
            onContinue={() => setPhase("result")}
          />
        ) : (
          <StudyResult
            word={word}
            passed={passed}
            isLast={isLast}
            onDone={onDone}
          />
        )}
      </div>
    </>
  );
}

function StudyResult({
  word,
  passed,
  isLast,
  onDone,
}: {
  word: Word;
  passed: Set<CheckType>;
  isLast: boolean;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { getToken } = useAuth();

  const handleDone = async () => {
    const checks = [...passed].filter((c) => c !== "context");
    if (checks.length > 0) {
      try {
        const token = await getToken();
        await setProgress(word.id, checks, token);
      } catch (err) {
        console.error("Failed to persist progress:", err);
      }
    }
    onDone();
  };

  // The checklist and "Passed X/Y" reflect THIS session only: checks the student
  // actually passed while the panel was open. Previously-mastered checks live
  // in `word.progress` (shown in the header as overall mastery) and must not be
  // re-counted in the per-check list.
  const passedChecks: CheckType[] = [...passed].filter((c) => c !== "context");
  // Skip the meaning check when the word has no translation, matching the
  // challenges flow (meaning only appears when a translation exists).
  const steps: FlowCheck[] = [];
  if (word.translation) steps.push("meaning");
  steps.push("listening", "writing", "speaking");
  const total = steps.length;
  const score = Math.round((passedChecks.length / total) * 100);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
      <p className="text-2xl font-semibold">{t("study.done")}</p>
      <p className="text-base text-muted-foreground">
        {t("study.passedChecks", { passed: passedChecks.length, total })}
      </p>
      <ul className="space-y-1 text-left text-base">
        {steps.map((step) => {
          const ok = passedChecks.includes(step);
          return (
            <li
              key={step}
              className={ok ? "text-emerald-600" : "text-destructive"}
            >
              {ok ? "✅" : "❌"} {t(`study.checkNames.${step}`)}
            </li>
          );
        })}
      </ul>
      <Badge
        variant={score >= 100 ? "default" : "secondary"}
        className="text-base"
      >
        {t("study.masteryScore", { score })}
      </Badge>
      <div className="flex w-full flex-col items-center justify-center gap-2 sm:flex-row">
        <Button
          variant="outline"
          className="h-12 w-full text-base sm:w-auto"
          onClick={handleDone}
        >
          {isLast ? t("study.close") : t("common.next")}
        </Button>
      </div>
    </div>
  );
}

// ─── Phase A: quick checks ───────────────────────────────────────────────────

// The four checks run in the guided flow. "context" is tracked separately by
// the AI practice chat, so it is excluded here.
type FlowCheck = Exclude<CheckType, "context">;

function Challenges({
  word,
  passed,
  onCredit,
  onContinue,
}: {
  word: Word;
  passed: Set<CheckType>;
  onCredit: (check: CheckType, ok: boolean) => void;
  onContinue: () => void;
}) {
  const { t } = useTranslation();
  // Speaking is always offered — Cloudflare Whisper handles transcription.
  // Skip the meaning check when the word has no translation: there is no
  // input to answer against, so auto-advance past it.
  const steps: FlowCheck[] = [];
  if (word.translation) steps.push("meaning");
  steps.push("listening", "writing", "speaking");
  const [index, setIndex] = useState(0);
  const current = steps[index];
  const isLast = index === steps.length - 1;

  const next = () => (isLast ? onContinue() : setIndex((i) => i + 1));
  const back = () => setIndex((i) => Math.max(0, i - 1));

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto">
      <div className="flex items-center justify-between text-base text-muted-foreground">
        <span>
          {t("study.quickChecks", {
            current: index + 1,
            total: steps.length,
          })}
        </span>
      </div>

      {current === "listening" && (
        <ListeningChallenge
          word={word}
          stepNumber={index + 1}
          onResult={(ok) => onCredit("listening", ok)}
          onNext={next}
          onBack={back}
          isFirst={index === 0}
          isLast={isLast}
        />
      )}
      {current === "meaning" && (
        <MeaningChallenge
          word={word}
          stepNumber={index + 1}
          onResult={(ok) => onCredit("meaning", ok)}
          onNext={next}
          onBack={back}
          isFirst={index === 0}
          isLast={isLast}
        />
      )}
      {current === "writing" && (
        <WritingChallenge
          word={word}
          stepNumber={index + 1}
          onResult={(ok) => onCredit("writing", ok)}
          onNext={next}
          onBack={back}
          isFirst={index === 0}
          isLast={isLast}
        />
      )}
      {current === "speaking" && (
        <SpeakingChallenge
          word={word}
          stepNumber={index + 1}
          onResult={(ok) => onCredit("speaking", ok)}
          onNext={next}
          onBack={back}
          isFirst={index === 0}
          isLast={isLast}
        />
      )}

      {passed.size > 0 && (
        <p className="text-base text-muted-foreground">
          {t("study.passed", { checks: [...passed].join(", ") })}
        </p>
      )}
    </div>
  );
}

function ChallengeFooter({
  result,
  onNext,
  onBack,
  isFirst,
  isLast,
}: {
  result: boolean | null;
  onNext: () => void;
  onBack: () => void;
  isFirst: boolean;
  isLast: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2 pt-2">
      <Button
        variant="ghost"
        className="h-11 px-3 text-base"
        onClick={onBack}
        disabled={isFirst}
      >
        {t("common.back")}
      </Button>
      <div className="ml-auto flex items-center gap-2">
        {result === true && <span className="text-xl text-emerald-600">✓</span>}
        {result === false && (
          <span className="text-base text-destructive">
            {t("study.tryAgain")}
          </span>
        )}
        <Button className="h-11 px-4 text-base" onClick={onNext}>
          {isLast ? t("study.seeResults") : t("common.next")}
        </Button>
      </div>
    </div>
  );
}

function ListeningChallenge({
  word,
  stepNumber,
  onResult,
  onNext,
  onBack,
  isFirst,
  isLast,
}: {
  word: Word;
  stepNumber: number;
  onResult: (ok: boolean) => void;
  onNext: () => void;
  onBack: () => void;
  isFirst: boolean;
  isLast: boolean;
}) {
  const { t } = useTranslation();
  const { getToken } = useAuth();
  const [result, setResult] = useState<boolean | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentence, setSentence] = useState<PracticeSentence | null>(null);
  const [feedback, setFeedback] = useState<CheckWritingResponse | null>(null);
  const [value, setValue] = useState("");
  const loadedRef = useRef(false);

  // A fresh AI-generated sentence that uses the target word, to dictate. Load
  // exactly once per mount so a token refresh or re-render can't swap the
  // sentence mid-exercise (which would make a correct answer fail the check).
  const loadSentence =
    useCallback(async (): Promise<PracticeSentence | null> => {
      setLoading(true);
      setError(null);
      try {
        const next = await getPracticeSentence(word.id, await getToken());
        setSentence(next);
        return next;
      } catch (err) {
        setError((err as ApiError).message ?? t("study.audioError"));
        return null;
      } finally {
        setLoading(false);
      }
    }, [word.id, getToken, t]);

  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    void loadSentence();
  }, [loadSentence]);

  // Play a given sentence's audio. Split out from `speak` so a freshly
  // generated sentence can be autoplayed before React commits the new state.
  const playAudio = async (s: PracticeSentence) => {
    setError(null);
    setPlaying(true);
    try {
      const blob = await fetchSpeech(s.text, await getToken());
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => {
        setPlaying(false);
        URL.revokeObjectURL(url);
      };
      await audio.play();
    } catch (err) {
      setPlaying(false);
      setError((err as ApiError).message ?? t("study.playError"));
    }
  };

  // "New sentence" — discard the current one, fetch a fresh exercise, and
  // autoplay it (the click is a user gesture, so playback is allowed).
  const regenerate = async () => {
    setResult(null);
    setFeedback(null);
    setValue("");
    const next = await loadSentence();
    if (next) void playAudio(next);
  };

  const speak = async () => {
    if (!sentence) return;
    await playAudio(sentence);
  };

  const submit = async () => {
    if (!sentence || !value.trim() || checking) return;
    setChecking(true);
    setError(null);
    try {
      const res = await checkWriting(
        sentence.text,
        value.trim(),
        await getToken(),
      );
      setFeedback(res);
      setResult(res.passed);
      onResult(res.passed);
    } catch (err) {
      setError((err as ApiError).message ?? t("study.checkError"));
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <p className="text-lg font-medium">
        {t("study.listeningTitle", { step: stepNumber })}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          variant="outline"
          className="h-11 text-base"
          onClick={speak}
          disabled={playing || loading || !sentence}
        >
          {loading
            ? t("study.generating")
            : playing
              ? t("study.playing")
              : t("study.playAudio")}
        </Button>
        <Button
          variant="ghost"
          className="h-11 text-base"
          onClick={regenerate}
          disabled={loading}
        >
          {t("study.newSentence")}
        </Button>
      </div>
      {error && <p className="text-base text-destructive">{error}</p>}
      <div className="mt-auto space-y-3">
        <Textarea
          className="min-h-14 text-base"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder={t("study.typeHeard")}
        />
        <div className="flex justify-end">
          <Button
            className="h-11 px-5 text-base"
            onClick={submit}
            disabled={checking || !value.trim()}
          >
            {t("common.check")}
          </Button>
        </div>
        {feedback && !feedback.passed && (
          <p className="text-base text-muted-foreground">
            {t("study.match", { score: feedback.score })}
            {feedback.missedWords.length > 0 &&
              t("study.missing", { words: feedback.missedWords.join(", ") })}
            {t("study.answer", { answer: feedback.expectedText })}
          </p>
        )}
      </div>
      <ChallengeFooter
        result={result}
        onNext={onNext}
        onBack={onBack}
        isFirst={isFirst}
        isLast={isLast}
      />
    </div>
  );
}

function MeaningChallenge({
  word,
  stepNumber,
  onResult,
  onNext,
  onBack,
  isFirst,
  isLast,
}: {
  word: Word;
  stepNumber: number;
  onResult: (ok: boolean) => void;
  onNext: () => void;
  onBack: () => void;
  isFirst: boolean;
  isLast: boolean;
}) {
  const { t } = useTranslation();
  const { getToken } = useAuth();
  const correct = word.translation ?? "";
  const [result, setResult] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [value, setValue] = useState("");

  // No translation to test against — treat as an automatic pass-through.
  if (!correct) {
    return (
      <div className="space-y-3">
        <p className="text-lg font-medium">
          {t("study.meaningNoTranslation", { step: stepNumber })}
        </p>
        <ChallengeFooter
          result={null}
          onNext={onNext}
          onBack={onBack}
          isFirst={isFirst}
          isLast={isLast}
        />
      </div>
    );
  }

  const submit = async () => {
    if (!value.trim() || checking) return;
    setChecking(true);
    setError(null);
    try {
      const res = await checkMeaning(
        word.term,
        correct,
        value.trim(),
        await getToken(),
      );
      setFeedback(res.feedback);
      setResult(res.passed);
      onResult(res.passed);
    } catch (err) {
      setError((err as ApiError).message ?? t("study.checkError"));
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <p className="text-lg font-medium">
        {t("study.meaningTitle", { step: stepNumber, term: word.term })}
      </p>
      {error && <p className="text-base text-destructive">{error}</p>}
      <div className="mt-auto space-y-3">
        <Textarea
          className="min-h-14 text-base"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder={t("study.meaningPlaceholder")}
        />
        <div className="flex justify-end">
          <Button
            className="h-11 px-5 text-base"
            onClick={submit}
            disabled={checking || !value.trim()}
          >
            {t("common.check")}
          </Button>
        </div>
        {feedback && (
          <p className="text-base text-muted-foreground">{feedback}</p>
        )}
      </div>
      <ChallengeFooter
        result={result}
        onNext={onNext}
        onBack={onBack}
        isFirst={isFirst}
        isLast={isLast}
      />
    </div>
  );
}

function WritingChallenge({
  word,
  stepNumber,
  onResult,
  onNext,
  onBack,
  isFirst,
  isLast,
}: {
  word: Word;
  stepNumber: number;
  onResult: (ok: boolean) => void;
  onNext: () => void;
  onBack: () => void;
  isFirst: boolean;
  isLast: boolean;
}) {
  const { t } = useTranslation();
  const { getToken } = useAuth();
  const [value, setValue] = useState("");
  const [result, setResult] = useState<boolean | null>(null);
  const [hint, setHint] = useState<string | null>(word.translation ?? null);
  const [loadingHint, setLoadingHint] = useState(true);
  const loadedRef = useRef(false);

  // Show a Spanish sentence that uses the word as the prompt. Fall back to the
  // bare translation if the AI sentence can't be generated.
  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    void (async () => {
      try {
        const s = await getPracticeSentence(word.id, await getToken());
        if (s.translation) setHint(s.translation);
      } catch {
        // keep the bare translation as the hint
      } finally {
        setLoadingHint(false);
      }
    })();
  }, [word.id, getToken]);

  const submit = () => {
    const ok = normalize(value) === normalize(word.term);
    setResult(ok);
    onResult(ok);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <p className="text-lg font-medium">
        {t("study.writingTitle", { step: stepNumber })}
      </p>
      <p className="text-base text-muted-foreground">
        {loadingHint
          ? t("study.generating")
          : hint
            ? `“${hint}”`
            : t("study.useAudioHint")}
      </p>
      <div className="mt-auto space-y-3">
        <Textarea
          className="min-h-14 text-base"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={t("study.typeWord")}
        />
        <div className="flex justify-end">
          <Button className="h-11 px-5 text-base" onClick={submit}>
            {t("common.check")}
          </Button>
        </div>
      </div>
      <ChallengeFooter
        result={result}
        onNext={onNext}
        onBack={onBack}
        isFirst={isFirst}
        isLast={isLast}
      />
    </div>
  );
}

function SpeakingChallenge({
  word,
  stepNumber,
  onResult,
  onNext,
  onBack,
  isFirst,
  isLast,
}: {
  word: Word;
  stepNumber: number;
  onResult: (ok: boolean) => void;
  onNext: () => void;
  onBack: () => void;
  isFirst: boolean;
  isLast: boolean;
}) {
  const { t } = useTranslation();
  const { getToken } = useAuth();
  const [result, setResult] = useState<boolean | null>(null);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const start = async () => {
    setError(null);
    setResult(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => {
          t.stop();
        });
        setRecording(false);
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        try {
          const res = await checkSpeech(blob, word.term, await getToken());
          setResult(res.passed);
          onResult(res.passed);
        } catch (err) {
          setError((err as ApiError).message ?? t("study.speechError"));
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError(t("study.micError"));
    }
  };

  const stop = () => recorderRef.current?.stop();

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <p className="text-lg font-medium">
        {t("study.speakingTitle", { step: stepNumber, term: word.term })}
      </p>
      <div className="flex flex-1 flex-col items-center justify-center gap-3">
        <Button
          variant={recording ? "destructive" : "outline"}
          className="h-20 px-10 text-lg"
          onClick={recording ? stop : start}
        >
          {recording ? t("study.stop") : t("study.speak")}
        </Button>
        {error && <p className="text-base text-destructive">{error}</p>}
      </div>
      <ChallengeFooter
        result={result}
        onNext={onNext}
        onBack={onBack}
        isFirst={isFirst}
        isLast={isLast}
      />
    </div>
  );
}

// ─── helpers ─────────────────────────────────────────────────────────────────

function normalize(value: string): string {
  return value.trim().toLowerCase();
}
