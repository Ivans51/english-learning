import { useAuth } from "@clerk/react";
import type {
  ChatMessage,
  CheckType,
  CheckWritingResponse,
  PracticeSentence,
  Word,
} from "@english-learning/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ApiError } from "@/lib/api";
import {
  checkMeaning,
  checkSpeech,
  checkWriting,
  fetchSpeech,
} from "../../practice/practice.api";
import { useCheckWord } from "../hooks/useCheckWord";
import { usePracticeChat } from "../hooks/usePracticeChat";
import { getPracticeSentence } from "../words.api";

/**
 * Guided "Validar conocimiento" panel for one word (PER-107).
 *
 * Phase A runs four quick checks (listening, meaning, writing, speaking) — audio
 * and voice use Cloudflare (Aura 2 TTS + Whisper STT). Phase B is the AI step: a
 * random example sentence that uses the word, then the student writes their own
 * sentence, which Mistral validates. The panel is controlled by the page.
 */
export function StudySheet({
  word,
  open,
  onOpenChange,
}: {
  word: Word | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-black/30 supports-backdrop-filter:backdrop-blur-md"
        className="flex max-h-[90vh] w-full flex-col gap-0 p-0 text-base sm:max-w-lg"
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
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

type Phase = "challenges" | "ai";

function StudyBody({
  word,
  onDone,
}: {
  word: Word;
  onDone: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("challenges");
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

  const score = word.progress?.masteryScore ?? 0;
  const checks = word.progress?.checksPassed ?? [];

  return (
    <>
      <DialogHeader className="border-b p-4">
        <DialogTitle className="flex items-center gap-2 text-lg">
          <span>{word.term}</span>
        </DialogTitle>
        <DialogDescription className="flex items-center gap-2 text-base">
          <span>Mastery</span>
          <Badge variant={score >= 100 ? "default" : "secondary"}>
            {score}%
          </Badge>
          <span className="text-sm">({checks.length}/5 checks)</span>
        </DialogDescription>
      </DialogHeader>

      <div className="h-[50vh] p-4">
        {phase === "challenges" ? (
          <Challenges
            word={word}
            passed={passed}
            onCredit={credit}
            onContinue={() => setPhase("ai")}
          />
        ) : (
          <PracticeExercise
            word={word}
            onCredit={(ok) => credit("context", ok)}
            onDone={onDone}
          />
        )}
      </div>
    </>
  );
}

// ─── Phase A: quick checks ───────────────────────────────────────────────────

const CHALLENGE_ORDER: CheckType[] = ["listening", "meaning", "writing"];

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
  // Speaking is always offered — Cloudflare Whisper handles transcription.
  const steps: CheckType[] = [...CHALLENGE_ORDER, "speaking"];
  const [index, setIndex] = useState(0);
  const current = steps[index];
  const isLast = index === steps.length - 1;

  const next = () => (isLast ? onContinue() : setIndex((i) => i + 1));
  const back = () => setIndex((i) => Math.max(0, i - 1));

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto">
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          Quick checks {index + 1}/{steps.length}
        </span>
        <span>AI · Cloudflare</span>
      </div>

      {current === "listening" && (
        <ListeningChallenge
          word={word}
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
          onResult={(ok) => onCredit("speaking", ok)}
          onNext={next}
          onBack={back}
          isFirst={index === 0}
          isLast={isLast}
        />
      )}

      {passed.size > 0 && (
        <p className="text-sm text-muted-foreground">
          Passed: {[...passed].join(", ")}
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
  return (
    <div className="flex items-center gap-2 pt-2">
      <Button variant="ghost" size="sm" onClick={onBack} disabled={isFirst}>
        Back
      </Button>
      <div className="ml-auto flex items-center gap-2">
        {result === true && (
          <span className="text-base text-emerald-600">✓</span>
        )}
        {result === false && (
          <span className="text-base text-destructive">✗ Try again</span>
        )}
        <Button size="sm" onClick={onNext}>
          {isLast ? "Continue to AI" : "Next"}
        </Button>
      </div>
    </div>
  );
}

function ListeningChallenge({
  word,
  onResult,
  onNext,
  onBack,
  isFirst,
  isLast,
}: {
  word: Word;
  onResult: (ok: boolean) => void;
  onNext: () => void;
  onBack: () => void;
  isFirst: boolean;
  isLast: boolean;
}) {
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
  const loadSentence = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSentence(await getPracticeSentence(word.id, await getToken()));
    } catch (err) {
      setError((err as ApiError).message ?? "Could not generate the audio.");
    } finally {
      setLoading(false);
    }
  }, [word.id, getToken]);

  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    void loadSentence();
  }, [loadSentence]);

  // "New sentence" — discard the current one and fetch a fresh exercise.
  const regenerate = () => {
    setResult(null);
    setFeedback(null);
    setValue("");
    void loadSentence();
  };

  const speak = async () => {
    if (!sentence) return;
    setError(null);
    setPlaying(true);
    try {
      const blob = await fetchSpeech(sentence.text, await getToken());
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => {
        setPlaying(false);
        URL.revokeObjectURL(url);
      };
      await audio.play();
    } catch (err) {
      setPlaying(false);
      setError((err as ApiError).message ?? "Could not play the audio.");
    }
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
      setError((err as ApiError).message ?? "Could not check your answer.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <p className="text-base font-medium">
        1. Listening — type what you hear.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={speak}
          disabled={playing || loading || !sentence}
        >
          {loading ? "Generating…" : playing ? "Playing…" : "🔊 Play audio"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={regenerate}
          disabled={loading}
        >
          🔁 New sentence
        </Button>
      </div>
      {error && <p className="text-base text-destructive">{error}</p>}
      <div className="mt-auto space-y-3">
        <Textarea
          className="text-base"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder="Type what you heard…"
        />
        <div className="flex justify-end">
          <Button
            size="sm"
            onClick={submit}
            disabled={checking || !value.trim()}
          >
            Check
          </Button>
        </div>
        {feedback && !feedback.passed && (
          <p className="text-base text-muted-foreground">
            {feedback.score}% match
            {feedback.missedWords.length > 0 && (
              <> — missing: {feedback.missedWords.join(", ")}</>
            )}
            . Answer: “{feedback.expectedText}”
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
  onResult,
  onNext,
  onBack,
  isFirst,
  isLast,
}: {
  word: Word;
  onResult: (ok: boolean) => void;
  onNext: () => void;
  onBack: () => void;
  isFirst: boolean;
  isLast: boolean;
}) {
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
        <p className="text-base font-medium">
          2. Meaning — no translation saved.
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
      setError((err as ApiError).message ?? "Could not check your answer.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <p className="text-base font-medium">
        2. Meaning — what does “{word.term}” mean?
      </p>
      {error && <p className="text-base text-destructive">{error}</p>}
      <div className="mt-auto space-y-3">
        <Textarea
          className="text-base"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder="Explain the meaning in your own words…"
        />
        <div className="flex justify-end">
          <Button
            size="sm"
            onClick={submit}
            disabled={checking || !value.trim()}
          >
            Check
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
  onResult,
  onNext,
  onBack,
  isFirst,
  isLast,
}: {
  word: Word;
  onResult: (ok: boolean) => void;
  onNext: () => void;
  onBack: () => void;
  isFirst: boolean;
  isLast: boolean;
}) {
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
      <p className="text-base font-medium">
        3. Writing — type the word in English.
      </p>
      <p className="text-base text-muted-foreground">
        {loadingHint
          ? "Generando…"
          : hint
            ? `“${hint}”`
            : "Use the audio as a hint."}
      </p>
      <div className="mt-auto space-y-3">
        <Textarea
          className="text-base"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Type the word…"
        />
        <div className="flex justify-end">
          <Button size="sm" onClick={submit}>
            Check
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
  onResult,
  onNext,
  onBack,
  isFirst,
  isLast,
}: {
  word: Word;
  onResult: (ok: boolean) => void;
  onNext: () => void;
  onBack: () => void;
  isFirst: boolean;
  isLast: boolean;
}) {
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
          setError((err as ApiError).message ?? "Could not check the speech.");
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError("Microphone access was denied or is unavailable.");
    }
  };

  const stop = () => recorderRef.current?.stop();

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <p className="text-base font-medium">4. Speaking — say “{word.term}”.</p>
      <div className="mt-auto space-y-3">
        <Button
          variant={recording ? "destructive" : "outline"}
          size="sm"
          onClick={recording ? stop : start}
        >
          {recording ? "⏹ Stop" : "🎤 Speak"}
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

// ─── Phase B: AI step (random phrase + write your own, Mistral-validated) ────

function PracticeExercise({
  word,
  onCredit,
  onDone,
}: {
  word: Word;
  onCredit: (ok: boolean) => void;
  onDone: () => void;
}) {
  const { getToken } = useAuth();
  const chatMutation = usePracticeChat();

  const [sentence, setSentence] = useState<PracticeSentence | null>(null);
  const [loadingSentence, setLoadingSentence] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [passed, setPassed] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const loadSentence = useCallback(async () => {
    setLoadingSentence(true);
    setLocalError(null);
    try {
      setSentence(await getPracticeSentence(word.id, await getToken()));
    } catch (err) {
      setLocalError((err as ApiError).message ?? "Could not load a sentence.");
    } finally {
      setLoadingSentence(false);
    }
  }, [word.id, getToken]);

  useEffect(() => {
    void loadSentence();
  }, [loadSentence]);

  const play = async () => {
    if (!sentence) return;
    setPlaying(true);
    setLocalError(null);
    try {
      const blob = await fetchSpeech(sentence.text, await getToken());
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => {
        setPlaying(false);
        URL.revokeObjectURL(url);
      };
      await audio.play();
    } catch (err) {
      setPlaying(false);
      setLocalError((err as ApiError).message ?? "Could not play the audio.");
    }
  };

  const send = async (override?: string) => {
    const trimmed = (override ?? input).trim();
    if (!trimmed || chatMutation.isPending || passed) return;
    setLocalError(null);
    const next: ChatMessage[] = [
      ...messages,
      { role: "user", content: trimmed },
    ];
    setMessages(next);
    setInput("");
    try {
      const res = await chatMutation.mutateAsync({
        wordId: word.id,
        messages: next,
      });
      setMessages([...next, { role: "assistant", content: res.reply }]);
      if (res.passedValidation) {
        setPassed(true);
        onCredit(true);
      }
    } catch {
      // error surfaced via chatMutation.error below
    }
  };

  const chatError = chatMutation.error as ApiError | null;

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-base font-medium">AI practice</p>
        <span className="text-sm text-muted-foreground">Mistral</span>
      </div>

      <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-muted-foreground">
            Oración de ejemplo
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={play}
            disabled={playing || !sentence}
          >
            {playing ? "Playing…" : "🔊 Escuchar"}
          </Button>
        </div>
        {loadingSentence ? (
          <p className="text-base text-muted-foreground">Generando…</p>
        ) : sentence ? (
          <>
            <p className="text-base font-medium">{sentence.text}</p>
            <p className="text-base text-muted-foreground">
              {sentence.translation}
            </p>
          </>
        ) : (
          <p className="text-base text-destructive">
            No se pudo generar la oración.
          </p>
        )}
      </div>

      <div className="min-h-24 flex-1 space-y-2 overflow-y-auto pr-1">
        {messages.map((m, i) => (
          <Bubble
            // biome-ignore lint/suspicious/noArrayIndexKey: append-only chat log
            key={i}
            sender={m.role}
            content={m.content}
          />
        ))}
        {chatMutation.isPending && (
          <p className="text-sm text-muted-foreground">Tutor is typing…</p>
        )}
      </div>

      {localError && <p className="text-base text-destructive">{localError}</p>}

      {chatError && (
        <AiErrorNotice
          error={chatError}
          onRetry={
            messages.length > 0
              ? () => send(messages[messages.length - 1]?.content ?? "")
              : undefined
          }
        />
      )}

      {passed ? (
        <div className="flex items-center gap-2">
          <Badge variant="default">✅ ¡Dominada en contexto!</Badge>
          <Button className="ml-auto" onClick={onDone}>
            Done
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-base font-medium">
            Escribe tu propia oración usando “{word.term}”.
          </p>
          <div className="flex gap-2">
            <Input
              className="text-base"
              autoFocus
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder="Write your sentence…"
            />
            <Button
              size="sm"
              onClick={() => send()}
              disabled={chatMutation.isPending || !input.trim()}
            >
              Check
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Bubble({
  sender,
  content,
}: {
  sender: "user" | "assistant";
  content: string;
}) {
  const isUser = sender === "user";
  return (
    <div
      className={`max-w-[85%] rounded-lg px-3 py-2 text-base ${
        isUser
          ? "ml-auto bg-primary text-primary-foreground"
          : "bg-muted text-foreground"
      }`}
    >
      {content}
    </div>
  );
}

// ─── helpers ─────────────────────────────────────────────────────────────────

function normalize(value: string): string {
  return value.trim().toLowerCase();
}
