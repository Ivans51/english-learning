import { useAuth } from "@clerk/react";
import type {
  ChatMessage,
  CheckType,
  PracticeSentence,
  Word,
} from "@english-learning/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import type { ApiError } from "@/lib/api";
import { checkSpeech, fetchSpeech } from "../../practice/practice.api";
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
  peers,
  open,
  onOpenChange,
}: {
  word: Word | null;
  peers: Word[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-black/30 supports-backdrop-filter:backdrop-blur-md"
        className="flex max-h-[90vh] w-full flex-col gap-0 p-0 text-base sm:max-w-lg"
      >
        {word && (
          <StudyBody
            key={word.id}
            word={word}
            peers={peers}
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
  peers,
  onDone,
}: {
  word: Word;
  peers: Word[];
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

      <div className="h-[58vh] p-4">
        {phase === "challenges" ? (
          <Challenges
            word={word}
            peers={peers}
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
  peers,
  passed,
  onCredit,
  onContinue,
}: {
  word: Word;
  peers: Word[];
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
    <div className="h-full space-y-4 overflow-y-auto">
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          Quick checks {index + 1}/{steps.length}
        </span>
        <span>AI · Cloudflare</span>
      </div>

      {current === "listening" && (
        <ListeningChallenge
          word={word}
          peers={peers}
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
          peers={peers}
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
  peers,
  onResult,
  onNext,
  onBack,
  isFirst,
  isLast,
}: {
  word: Word;
  peers: Word[];
  onResult: (ok: boolean) => void;
  onNext: () => void;
  onBack: () => void;
  isFirst: boolean;
  isLast: boolean;
}) {
  const { getToken } = useAuth();
  const [result, setResult] = useState<boolean | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const speak = async () => {
    setError(null);
    setPlaying(true);
    try {
      const blob = await fetchSpeech(word.term, await getToken());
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

  const choose = (term: string) => {
    const ok = term === word.term;
    setResult(ok);
    onResult(ok);
  };

  const options = useMemo(
    () =>
      buildOptions(
        word.term,
        peers.map((p) => p.term),
      ),
    [word.term, peers],
  );

  return (
    <div className="space-y-3">
      <p className="text-base font-medium">1. Listening — what did you hear?</p>
      <Button variant="outline" size="sm" onClick={speak} disabled={playing}>
        {playing ? "Playing…" : "🔊 Play audio"}
      </Button>
      {error && <p className="text-base text-destructive">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        {options.map((term) => (
          <Button
            key={term}
            variant="outline"
            size="sm"
            className="justify-start"
            onClick={() => choose(term)}
          >
            {term}
          </Button>
        ))}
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
  peers,
  onResult,
  onNext,
  onBack,
  isFirst,
  isLast,
}: {
  word: Word;
  peers: Word[];
  onResult: (ok: boolean) => void;
  onNext: () => void;
  onBack: () => void;
  isFirst: boolean;
  isLast: boolean;
}) {
  const correct = word.translation ?? "";
  const options = useMemo(
    () =>
      correct
        ? buildOptions(
            correct,
            peers.map((p) => p.translation ?? ""),
          )
        : [],
    [correct, peers],
  );
  const [result, setResult] = useState<boolean | null>(null);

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

  const choose = (value: string) => {
    const ok = value === correct;
    setResult(ok);
    onResult(ok);
  };

  return (
    <div className="space-y-3">
      <p className="text-base font-medium">
        2. Meaning — what does “{word.term}” mean?
      </p>
      <div className="grid grid-cols-2 gap-2">
        {options.map((value) => (
          <Button
            key={value}
            variant="outline"
            size="sm"
            className="justify-start"
            onClick={() => choose(value)}
          >
            {value}
          </Button>
        ))}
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
  const [value, setValue] = useState("");
  const [result, setResult] = useState<boolean | null>(null);

  const submit = () => {
    const ok = normalize(value) === normalize(word.term);
    setResult(ok);
    onResult(ok);
  };

  return (
    <div className="space-y-3">
      <p className="text-base font-medium">
        3. Writing — type the word in English.
      </p>
      <p className="text-base text-muted-foreground">
        {word.translation
          ? `“${word.translation}”`
          : "Use the audio as a hint."}
      </p>
      <div className="flex gap-2">
        <Input
          className="text-base"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="Type the word…"
        />
        <Button size="sm" onClick={submit}>
          Check
        </Button>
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
    <div className="space-y-3">
      <p className="text-base font-medium">4. Speaking — say “{word.term}”.</p>
      <Button
        variant={recording ? "destructive" : "outline"}
        size="sm"
        onClick={recording ? stop : start}
      >
        {recording ? "⏹ Stop" : "🎤 Speak"}
      </Button>
      {error && <p className="text-base text-destructive">{error}</p>}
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

/** Correct answer + up to 3 distinct distractors, shuffled. */
function buildOptions(correct: string, all: string[]): string[] {
  const seen = new Set<string>([normalize(correct)]);
  const distractors: string[] = [];
  for (const candidate of all) {
    const key = normalize(candidate);
    if (!candidate || seen.has(key)) continue;
    seen.add(key);
    distractors.push(candidate);
    if (distractors.length === 3) break;
  }
  return shuffle([correct, ...distractors]);
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
