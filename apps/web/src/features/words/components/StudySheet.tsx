import type { ChatMessage, CheckType, Word } from "@english-learning/shared";
import { useMemo, useState } from "react";
import { AiErrorNotice } from "@/components/shared/AiErrorNotice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { ApiError } from "@/lib/api";
import { useCheckWord } from "../hooks/useCheckWord";
import { usePracticeChat } from "../hooks/usePracticeChat";

/**
 * Guided "Validar conocimiento" panel for one word (PER-107).
 *
 * Phase A runs 2–4 instant, locally-graded challenges (free, no Mistral).
 * Phase B is a focused Mistral chat that can complete mastery. The panel is
 * controlled so the page decides which word is open.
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
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        {word && (
          <StudyBody
            key={word.id}
            word={word}
            peers={peers}
            onDone={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

type Phase = "challenges" | "chat";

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
      <SheetHeader className="border-b p-4">
        <SheetTitle className="flex items-center gap-2">
          <span>{word.term}</span>
        </SheetTitle>
        <SheetDescription className="flex items-center gap-2">
          <span>Mastery</span>
          <Badge variant={score >= 100 ? "default" : "secondary"}>
            {score}%
          </Badge>
          <span className="text-xs">({checks.length}/5 checks)</span>
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 overflow-y-auto p-4">
        {phase === "challenges" ? (
          <Challenges
            word={word}
            peers={peers}
            passed={passed}
            onCredit={credit}
            onContinue={() => setPhase("chat")}
          />
        ) : (
          <ChatPhase word={word} onDone={onDone} />
        )}
      </div>
    </>
  );
}

// ─── Phase A: local challenges ───────────────────────────────────────────────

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
  // Speaking is optional and only offered when the browser supports it.
  const steps: CheckType[] = supportsSpeechRecognition()
    ? [...CHALLENGE_ORDER, "speaking"]
    : CHALLENGE_ORDER;
  const [index, setIndex] = useState(0);
  const current = steps[index];
  const isLast = index === steps.length - 1;

  const next = () => (isLast ? onContinue() : setIndex((i) => i + 1));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Quick checks {index + 1}/{steps.length}
        </span>
        <span>Free · no AI</span>
      </div>

      {current === "listening" && (
        <ListeningChallenge
          word={word}
          peers={peers}
          onResult={(ok) => onCredit("listening", ok)}
          onNext={next}
          isLast={isLast}
        />
      )}
      {current === "meaning" && (
        <MeaningChallenge
          word={word}
          peers={peers}
          onResult={(ok) => onCredit("meaning", ok)}
          onNext={next}
          isLast={isLast}
        />
      )}
      {current === "writing" && (
        <WritingChallenge
          word={word}
          onResult={(ok) => onCredit("writing", ok)}
          onNext={next}
          isLast={isLast}
        />
      )}
      {current === "speaking" && (
        <SpeakingChallenge
          word={word}
          onResult={(ok) => onCredit("speaking", ok)}
          onNext={next}
          isLast={isLast}
        />
      )}

      {passed.size > 0 && (
        <p className="text-xs text-muted-foreground">
          Passed: {[...passed].join(", ")}
        </p>
      )}
    </div>
  );
}

function ChallengeFooter({
  result,
  onNext,
  isLast,
}: {
  result: boolean | null;
  onNext: () => void;
  isLast: boolean;
}) {
  return (
    <div className="flex items-center gap-2 pt-2">
      <Button variant="ghost" size="sm" onClick={onNext}>
        Skip
      </Button>
      <div className="ml-auto flex items-center gap-2">
        {result === true && <span className="text-sm text-emerald-600">✓</span>}
        {result === false && (
          <span className="text-sm text-destructive">✗ Try again</span>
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
  isLast,
}: {
  word: Word;
  peers: Word[];
  onResult: (ok: boolean) => void;
  onNext: () => void;
  isLast: boolean;
}) {
  const options = useMemo(
    () =>
      buildOptions(
        word.term,
        peers.map((p) => p.term),
      ),
    [word.term, peers],
  );
  const [result, setResult] = useState<boolean | null>(null);

  const speak = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(word.term);
    u.lang = "en-US";
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };

  const choose = (term: string) => {
    const ok = term === word.term;
    setResult(ok);
    onResult(ok);
  };

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">1. Listening — what did you hear?</p>
      <Button variant="outline" size="sm" onClick={speak}>
        🔊 Play audio
      </Button>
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
      <ChallengeFooter result={result} onNext={onNext} isLast={isLast} />
    </div>
  );
}

function MeaningChallenge({
  word,
  peers,
  onResult,
  onNext,
  isLast,
}: {
  word: Word;
  peers: Word[];
  onResult: (ok: boolean) => void;
  onNext: () => void;
  isLast: boolean;
}) {
  const correct = word.translation ?? "";
  const options = useMemo(
    () =>
      buildOptions(
        correct,
        peers.map((p) => p.translation ?? ""),
      ),
    [correct, peers],
  );
  const [result, setResult] = useState<boolean | null>(null);

  // No translation to test against — treat as an automatic pass-through.
  if (!correct) {
    return (
      <div className="space-y-3">
        <p className="text-sm font-medium">
          2. Meaning — no translation saved.
        </p>
        <ChallengeFooter result={null} onNext={onNext} isLast={isLast} />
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
      <p className="text-sm font-medium">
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
      <ChallengeFooter result={result} onNext={onNext} isLast={isLast} />
    </div>
  );
}

function WritingChallenge({
  word,
  onResult,
  onNext,
  isLast,
}: {
  word: Word;
  onResult: (ok: boolean) => void;
  onNext: () => void;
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
      <p className="text-sm font-medium">
        3. Writing — type the word in English.
      </p>
      <p className="text-sm text-muted-foreground">
        {word.translation
          ? `“${word.translation}”`
          : "Use the audio as a hint."}
      </p>
      <div className="flex gap-2">
        <Input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="Type the word…"
        />
        <Button size="sm" onClick={submit}>
          Check
        </Button>
      </div>
      <ChallengeFooter result={result} onNext={onNext} isLast={isLast} />
    </div>
  );
}

function SpeakingChallenge({
  word,
  onResult,
  onNext,
  isLast,
}: {
  word: Word;
  onResult: (ok: boolean) => void;
  onNext: () => void;
  isLast: boolean;
}) {
  const [result, setResult] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);

  const speak = () => {
    const SR = getSpeechRecognition();
    if (!SR) return;
    const rec = new SR();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.onresult = (event) => {
      const said = event.results?.[0]?.[0]?.transcript ?? "";
      const ok = normalize(said).includes(normalize(word.term));
      setResult(ok);
      setListening(false);
      onResult(ok);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  };

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">4. Speaking — say “{word.term}”.</p>
      <Button variant="outline" size="sm" onClick={speak} disabled={listening}>
        {listening ? "Listening…" : "🎤 Speak"}
      </Button>
      <ChallengeFooter result={result} onNext={onNext} isLast={isLast} />
    </div>
  );
}

// ─── Phase B: Mistral chat ───────────────────────────────────────────────────

function ChatPhase({ word, onDone }: { word: Word; onDone: () => void }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [passed, setPassed] = useState(false);
  const chatMutation = usePracticeChat();

  const opener = `¡Genial! Para dominar “${word.term}”, escríbeme una oración propia usándola, o pregúntame cualquier duda sobre esta palabra.`;

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || chatMutation.isPending || passed) return;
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
      if (res.passedValidation) setPassed(true);
    } catch {
      // error surfaced via chatMutation.error below
    }
  };

  const error = chatMutation.error as ApiError | null;

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">AI practice</p>
        {passed && <Badge variant="default">✅ ¡Dominada en contexto!</Badge>}
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto">
        <Bubble sender="assistant" content={opener} />
        {messages.map((m, i) => (
          <Bubble
            // biome-ignore lint/suspicious/noArrayIndexKey: append-only chat log
            key={i}
            sender={m.role}
            content={m.content}
          />
        ))}
        {chatMutation.isPending && (
          <p className="text-xs text-muted-foreground">Tutor is typing…</p>
        )}
      </div>

      {error && (
        <AiErrorNotice
          error={error}
          onRetry={
            messages.length > 0
              ? () => send(messages[messages.length - 1]?.content ?? "")
              : undefined
          }
        />
      )}

      {passed ? (
        <Button onClick={onDone}>Done</Button>
      ) : (
        <div className="flex gap-2">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send(input)}
            placeholder="Write a sentence or ask a question…"
          />
          <Button
            size="sm"
            onClick={() => send(input)}
            disabled={chatMutation.isPending || !input.trim()}
          >
            Send
          </Button>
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
      className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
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

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: (event: {
    results?: { [index: number]: { [index: number]: { transcript: string } } };
  }) => void;
  onerror: () => void;
  onend: () => void;
  start: () => void;
}

function getSpeechRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function supportsSpeechRecognition(): boolean {
  return getSpeechRecognition() !== null;
}
