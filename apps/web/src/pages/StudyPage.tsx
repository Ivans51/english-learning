import { useAuth } from "@clerk/react";
import type {
  AiEvaluation,
  ExplanationLanguage,
  Level,
  StudyDifficulty,
  StudyMode,
  StudyPack,
  Word,
} from "@english-learning/shared";
import { studyAverage } from "@english-learning/shared";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Loader2,
  Mic,
  Play,
  RefreshCw,
  Square,
} from "lucide-react";
import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useCategories } from "@/features/categories/hooks/useCategories";
import { fetchSpeech } from "@/features/practice/practice.api";
import { StudyFeedbackPanel } from "@/features/study/components/StudyFeedbackPanel";
import { StudySettingsSheet } from "@/features/study/components/StudySettingsSheet";
import { StudySummary } from "@/features/study/components/StudySummary";
import { StudyTopBar } from "@/features/study/components/StudyTopBar";
import { StudyWordHeader } from "@/features/study/components/StudyWordHeader";
import { MODES, type Scores } from "@/features/study/constants";
import {
  completeStudy,
  evaluateExercise,
  evaluateSpeech,
  getRandomStudyWords,
  getStudyPack,
} from "@/features/study/study.api";
import type { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

type Results = Partial<Record<StudyMode, AiEvaluation>>;
type StudyView = "exercise" | "summary";

const formatDuration = (totalSeconds: number): string => {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
};

const RECORDING_MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

/** Compact "New sentence" action tucked inside each exercise card. */
function StudyRegenerateButton({
  loading,
  disabled,
  onClick,
}: {
  loading: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="-mt-1 -mr-1 h-8 gap-1.5 px-2 text-xs text-muted-foreground"
      onClick={onClick}
      disabled={disabled}
    >
      <RefreshCw
        className={cn(
          "size-4 text-amber-600 dark:text-amber-400",
          loading && "animate-spin",
        )}
      />
      {t("study.training.newSentence")}
    </Button>
  );
}

/**
 * Training view: one word, four AI-graded steps shown one at a time, with
 * filters and difficulty tucked into a settings sheet and a final summary.
 * A batch of random words is fetched up front so "next word" is instant;
 * each word's practice pack comes from a single Mistral call.
 */
export default function StudyPage() {
  const { t, i18n } = useTranslation();
  const explanationLanguage: ExplanationLanguage = i18n.language.startsWith(
    "en",
  )
    ? "en"
    : "es";
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const { data: categories = [] } = useCategories();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialWordId = searchParams.get("wordId") ?? undefined;
  const initialCategory = searchParams.get("category") ?? "";

  const [category, setCategory] = useState(initialCategory);
  const [level, setLevel] = useState<Level | "all">("all");
  const [difficulty, setDifficulty] = useState<StudyDifficulty>("intermediate");
  const [queue, setQueue] = useState<Word[]>([]);
  const [index, setIndex] = useState(0);
  const [loadingWord, setLoadingWord] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [pack, setPack] = useState<StudyPack | null>(null);
  const [packLoading, setPackLoading] = useState(false);
  const [packError, setPackError] = useState<string | null>(null);

  const [tab, setTab] = useState<StudyMode>("definition");
  const [view, setView] = useState<StudyView>("exercise");
  const [retryingFromSummary, setRetryingFromSummary] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<StudyMode, string>>({
    definition: "",
    translation: "",
    dictation: "",
    speaking: "",
  });
  const [results, setResults] = useState<Results>({});
  const [busyTab, setBusyTab] = useState<StudyMode | null>(null);
  const [completing, setCompleting] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);

  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 0.8>(1);
  const [speakingWord, setSpeakingWord] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const seenRef = useRef<string[]>([]);
  const startedRef = useRef(false);

  const word = queue[index];
  const allScored = MODES.every((m) => results[m]);
  const scores: Scores | null = allScored
    ? {
        definition: results.definition?.score ?? 0,
        translation: results.translation?.score ?? 0,
        dictation: results.dictation?.score ?? 0,
        speaking: results.speaking?.score ?? 0,
      }
    : null;
  const average = scores ? studyAverage(scores) : null;
  const activeResult = results[tab];

  const resetTabs = useCallback(() => {
    setAnswers({
      definition: "",
      translation: "",
      dictation: "",
      speaking: "",
    });
    setResults({});
    setTab("definition");
    setView("exercise");
    setRetryingFromSummary(false);
    setTranscript(null);
    setSpeechError(null);
    setSpeed(1);
    setPack(null);
    setPackError(null);
    setCompleteError(null);
  }, []);

  const startSession = useCallback(
    async (nextCategory: string, nextLevel: Level | "all", wordId?: string) => {
      setLoadingWord(true);
      setError(null);
      resetTabs();
      try {
        const words = await getRandomStudyWords(
          { category: nextCategory || "all", level: nextLevel, wordId },
          [],
          await getToken(),
        );
        seenRef.current = words.map((w) => w.id);
        setQueue(words);
        setIndex(0);
      } catch (err) {
        setError((err as ApiError).message ?? t("study.training.loadError"));
        setQueue([]);
      } finally {
        setLoadingWord(false);
      }
    },
    [getToken, resetTabs, t],
  );

  // First load only (honors ?wordId= / ?category= deep links from WordsPage);
  // startedRef guards re-runs, later loads go through the filter handlers.
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentional mount-only effect
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void startSession(initialCategory, "all", initialWordId);
  }, []);

  // Tick the elapsed-time indicator while a speaking answer is being recorded.
  useEffect(() => {
    if (!recording) return;
    setRecordingSeconds(0);
    const interval = window.setInterval(() => {
      setRecordingSeconds((seconds) => seconds + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [recording]);

  // Autofocus the active typed answer when the word, step, view or difficulty
  // changes, and whenever a fresh pack arrives (the textarea only renders
  // once the pack is in, so the first focus attempt would miss it).
  // biome-ignore lint/correctness/useExhaustiveDependencies: tab/view/word/difficulty/pack are intentional triggers, not all used inside
  useEffect(() => {
    if (view !== "exercise" || tab === "speaking") return;
    document.getElementById("study-answer")?.focus({ preventScroll: true });
  }, [tab, view, word?.id, difficulty, pack]);

  // Fetch the practice pack when the word or the difficulty changes.
  useEffect(() => {
    if (!word) return;
    let cancelled = false;
    setPackLoading(true);
    setPackError(null);
    void (async () => {
      try {
        const next = await getStudyPack(
          word.id,
          await getToken(),
          undefined,
          false,
          undefined,
          difficulty,
        );
        if (!cancelled) setPack(next);
      } catch (err) {
        if (!cancelled)
          setPackError(
            (err as ApiError).message ?? t("study.training.packError"),
          );
      } finally {
        if (!cancelled) setPackLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [word, getToken, t, difficulty]);

  const goNext = async () => {
    if (loadingWord) return;
    resetTabs();
    if (index + 1 < queue.length) {
      setIndex(index + 1);
      return;
    }
    setLoadingWord(true);
    setError(null);
    try {
      const token = await getToken();
      let words = await getRandomStudyWords(
        { category: category || "all", level },
        seenRef.current,
        token,
      );
      if (words.length === 0) {
        // Catalog exhausted for this filter: start a new cycle.
        seenRef.current = [];
        words = await getRandomStudyWords(
          { category: category || "all", level },
          [],
          token,
        );
      }
      seenRef.current = [...seenRef.current, ...words.map((w) => w.id)];
      setQueue(words);
      setIndex(0);
    } catch (err) {
      setError((err as ApiError).message ?? t("study.training.loadError"));
    } finally {
      setLoadingWord(false);
    }
  };

  const changeCategory = (slug: string) => {
    setCategory(slug);
    void startSession(slug, level);
  };
  const changeLevel = (value: Level | "all") => {
    setLevel(value);
    void startSession(category, value);
  };

  /**
   * Difficulty change: the pack is regenerated at the new difficulty (effect
   * above), so pack-dependent steps (translation/dictation/speaking) reset;
   * the definition step (word term only) keeps its answer.
   */
  const changeDifficulty = (next: StudyDifficulty) => {
    if (next === difficulty) return;
    setDifficulty(next);
    setAnswers((a) => ({ ...a, translation: "", dictation: "", speaking: "" }));
    setResults((r) => ({
      ...r,
      translation: undefined,
      dictation: undefined,
      speaking: undefined,
    }));
    setTranscript(null);
    setSpeechError(null);
    setCompleteError(null);
    setRetryingFromSummary(false);
    if (view === "summary") {
      setView("exercise");
      setTab(results.definition ? "translation" : "definition");
    }
    // Refocus the typed input right away — inside the click gesture so
    // mobile browsers also open the keyboard; the effect above re-focuses
    // again once the regenerated pack renders.
    if (view === "exercise" && tab !== "speaking") {
      document.getElementById("study-answer")?.focus({ preventScroll: true });
    }
  };

  /** TTS via Cloudflare, falling back to browser speechSynthesis. */
  const playText = async (
    text: string,
    rate: number,
    onDone: () => void,
  ): Promise<void> => {
    try {
      const blob = await fetchSpeech(text, await getToken());
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.playbackRate = rate;
      audio.onended = () => {
        URL.revokeObjectURL(url);
        onDone();
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        onDone();
      };
      await audio.play();
    } catch {
      try {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "en-US";
        utterance.rate = rate;
        utterance.onend = onDone;
        utterance.onerror = onDone;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utterance);
      } catch {
        onDone();
      }
    }
  };

  const playDictation = () => {
    if (!pack || playing) return;
    setPlaying(true);
    void playText(pack.dictationSentence, speed, () => {
      setPlaying(false);
      // Send the focus back to the answer box once the audio ends, so the
      // student can type what they heard without tapping the field.
      document.getElementById("study-answer")?.focus({ preventScroll: true });
    });
  };

  const switchDirection = async () => {
    if (!word || !pack || packLoading) return;
    const opposite =
      pack.translationPrompt.direction === "en-es" ? "es-en" : "en-es";
    setPackLoading(true);
    setPackError(null);
    try {
      setPack(
        await getStudyPack(
          word.id,
          await getToken(),
          opposite,
          false,
          undefined,
          difficulty,
        ),
      );
      setAnswers((a) => ({ ...a, translation: "" }));
      setResults((r) => ({ ...r, translation: undefined }));
    } catch (err) {
      setPackError((err as ApiError).message ?? t("study.training.packError"));
    } finally {
      setPackLoading(false);
    }
  };

  /** Fresh pack for the same direction; the old answers no longer apply. */
  const regeneratePack = async () => {
    if (!word || !pack || packLoading) return;
    setPackLoading(true);
    setPackError(null);
    try {
      setPack(
        await getStudyPack(
          word.id,
          await getToken(),
          pack.translationPrompt.direction,
          true,
          undefined,
          difficulty,
        ),
      );
      setAnswers((a) => ({
        ...a,
        translation: "",
        dictation: "",
        speaking: "",
      }));
      setResults((r) => ({
        ...r,
        translation: undefined,
        dictation: undefined,
        speaking: undefined,
      }));
      setTranscript(null);
      setSpeechError(null);
    } catch (err) {
      setPackError((err as ApiError).message ?? t("study.training.packError"));
    } finally {
      setPackLoading(false);
    }
  };

  const submitTyped = async (mode: Exclude<StudyMode, "speaking">) => {
    if (!word || busyTab) return;
    const userAnswer = answers[mode].trim();
    if (!userAnswer) return;
    setBusyTab(mode);
    try {
      const input =
        mode === "definition"
          ? {
              mode,
              promptText: word.term,
              userAnswer,
              language: explanationLanguage,
            }
          : mode === "translation" && pack
            ? {
                mode,
                promptText: pack.translationPrompt.sentence,
                referenceAnswer: pack.translationPrompt.referenceAnswer,
                direction: pack.translationPrompt.direction,
                userAnswer,
                language: explanationLanguage,
              }
            : mode === "dictation" && pack
              ? {
                  mode,
                  promptText: pack.dictationSentence,
                  userAnswer,
                  language: explanationLanguage,
                }
              : null;
      if (!input) return;
      const result = await evaluateExercise(
        word.id,
        { ...input, difficulty },
        await getToken(),
      );
      setResults((r) => ({ ...r, [mode]: result }));
    } catch (err) {
      setPackError((err as ApiError).message ?? t("study.training.packError"));
    } finally {
      setBusyTab(null);
    }
  };

  /** Enter sends the answer; Shift+Enter keeps the newline. */
  const submitOnEnter =
    (mode: Exclude<StudyMode, "speaking">) =>
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
      e.preventDefault();
      void submitTyped(mode);
    };

  const startRecording = async () => {
    setPackError(null);
    setSpeechError(null);
    setTranscript(null);
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setSpeechError(t("study.micError"));
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setSpeechError(t("study.micError"));
      return;
    }

    try {
      const mimeType = RECORDING_MIME_CANDIDATES.find(
        (type) => MediaRecorder.isTypeSupported?.(type) ?? false,
      );
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onerror = () => {
        stream.getTracks().forEach((track) => {
          track.stop();
        });
        setRecording(false);
        setSpeechError(t("study.training.speechCheckError"));
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => {
          track.stop();
        });
        setRecording(false);
        void (async () => {
          if (!word || !pack) return;
          const blob = new Blob(chunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });
          if (blob.size === 0) {
            setSpeechError(t("study.training.noSpeech"));
            return;
          }
          setBusyTab("speaking");
          try {
            const res = await evaluateSpeech(
              word.id,
              blob,
              pack.speakingSentence,
              await getToken(),
              explanationLanguage,
              undefined,
              difficulty,
            );
            setTranscript(res.transcript);
            setResults((r) => ({ ...r, speaking: res }));
          } catch (err) {
            setSpeechError(
              (err as ApiError).message ?? t("study.training.speechCheckError"),
            );
          } finally {
            setBusyTab(null);
          }
        })();
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      stream.getTracks().forEach((track) => {
        track.stop();
      });
      setSpeechError(t("study.micError"));
    }
  };

  const stopRecording = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
      return;
    }
    setRecording(false);
  };

  /** Advance sequentially; after retrying a step from the summary, go back. */
  const continueFlow = () => {
    if (retryingFromSummary) {
      setRetryingFromSummary(false);
      if (allScored) {
        setView("summary");
        return;
      }
    }
    const next = MODES[MODES.indexOf(tab) + 1];
    if (next) {
      setTab(next);
      return;
    }
    if (allScored) {
      setView("summary");
      return;
    }
    const missing = MODES.find((m) => !results[m]);
    if (missing) setTab(missing);
  };

  /** Drop one step's result (and its transcript for speaking) so it can be redone. */
  const clearStepResult = (mode: StudyMode) => {
    setResults((r) => {
      const next = { ...r };
      delete next[mode];
      return next;
    });
    if (mode === "speaking") {
      setTranscript(null);
      setSpeechError(null);
    }
    setPackError(null);
    setCompleteError(null);
  };

  /** Retry from the summary: afterwards Continue returns there. */
  const retryStep = (mode: StudyMode) => {
    if (busyTab) return;
    clearStepResult(mode);
    setTab(mode);
    setRetryingFromSummary(true);
    setView("exercise");
  };

  /**
   * Retry from a step's feedback panel: stay on the step with a fresh
   * attempt (typed answer kept for editing). `retryingFromSummary` is left
   * untouched, so Continue still returns to the summary when this retry
   * itself was started from there.
   */
  const retryCurrentStep = () => {
    if (busyTab) return;
    clearStepResult(tab);
  };

  const completeWord = async () => {
    if (!word || !scores || completing) return;
    setCompleting(true);
    setCompleteError(null);
    try {
      const updated = await completeStudy(word.id, scores, await getToken());
      setQueue((q) => q.map((w) => (w.id === updated.id ? updated : w)));
      void queryClient.invalidateQueries({ queryKey: ["words"] });
      await goNext();
    } catch (err) {
      setCompleteError(
        (err as ApiError).message ?? t("study.training.completeError"),
      );
    } finally {
      setCompleting(false);
    }
  };

  const packBlocking = packLoading && tab !== "definition";
  const canSubmitTyped =
    tab !== "speaking" &&
    !!answers[tab].trim() &&
    busyTab === null &&
    (tab === "definition" || (!!pack && !packLoading));

  const sessionError = error && (
    <div className="space-y-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3">
      <p className="text-base text-destructive">{error}</p>
      <Button
        type="button"
        variant="outline"
        className="h-11 text-base"
        onClick={() => void startSession(category, level)}
      >
        {t("study.training.retry")}
      </Button>
    </div>
  );

  return (
    <div className="flex h-dvh min-h-0 flex-col md:h-auto md:min-h-[calc(100dvh-8rem)]">
      <StudyTopBar
        activeMode={view === "exercise" ? tab : null}
        results={results}
        interactive={view === "exercise" && busyTab === null}
        onSelectMode={(mode) => {
          if (results[mode] && !busyTab) setTab(mode);
        }}
        onExit={() => navigate("/words")}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {!word ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:overflow-visible md:px-0 md:py-6">
          <div className="mx-auto w-full max-w-2xl space-y-4">
            {sessionError}
            {loadingWord ? (
              <p className="text-base text-muted-foreground">
                {t("study.training.loadingWord")}
              </p>
            ) : (
              !error && (
                <p className="text-base text-muted-foreground">
                  {t("study.training.noWords")}
                </p>
              )
            )}
          </div>
        </div>
      ) : view === "summary" && scores && average !== null ? (
        <StudySummary
          word={word}
          scores={scores}
          average={average}
          completing={completing}
          error={completeError}
          onComplete={() => void completeWord()}
          onRetryStep={retryStep}
          onSkip={() => void goNext()}
        />
      ) : (
        <>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4 md:overflow-visible md:px-0 md:py-6">
            <div
              className={cn(
                "mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5",
                tab === "speaking" && "justify-center pb-4",
              )}
            >
              {sessionError}
              <StudyWordHeader
                word={word}
                step={MODES.indexOf(tab) + 1}
                label={t(`study.training.tabs.${tab}`)}
                speakingWord={speakingWord}
                onListen={() => {
                  setSpeakingWord(true);
                  void playText(word.term, 1, () => setSpeakingWord(false));
                }}
              />

              {packError && (
                <p className="text-center text-base text-destructive">
                  {packError}
                </p>
              )}

              <div
                className={cn(
                  "relative",
                  tab !== "definition" && !pack ? "min-h-40" : "min-h-32",
                  packBlocking && "pointer-events-none select-none blur-[2px]",
                )}
              >
                {tab === "definition" && (
                  <div className="space-y-3">
                    <p className="text-lg font-medium">
                      {t("study.training.definitionPrompt", {
                        term: word.term,
                      })}
                    </p>
                    <Textarea
                      id="study-answer"
                      className="min-h-24 text-base"
                      value={answers.definition}
                      onKeyDown={submitOnEnter("definition")}
                      onChange={(e) =>
                        setAnswers((a) => ({
                          ...a,
                          definition: e.target.value,
                        }))
                      }
                      placeholder={t("study.training.definitionPlaceholder")}
                    />
                  </div>
                )}

                {tab === "translation" && pack && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary" className="text-sm">
                        {pack.translationPrompt.direction === "en-es"
                          ? t("study.training.translationEnEs")
                          : t("study.training.translationEsEn")}
                      </Badge>
                      <Button
                        type="button"
                        variant="link"
                        className="h-9 px-1 text-sm"
                        onClick={() => void switchDirection()}
                        disabled={packLoading}
                      >
                        {t("study.training.switchDirection")}
                      </Button>
                    </div>
                    <div className="w-full rounded-xl bg-muted/50 p-4">
                      <div className="flex justify-end">
                        <StudyRegenerateButton
                          loading={packLoading}
                          disabled={packLoading}
                          onClick={() => void regeneratePack()}
                        />
                      </div>
                      <p className="mt-1 text-lg">
                        “{pack.translationPrompt.sentence}”
                      </p>
                    </div>
                    <Textarea
                      id="study-answer"
                      className="min-h-24 text-base"
                      value={answers.translation}
                      onKeyDown={submitOnEnter("translation")}
                      onChange={(e) =>
                        setAnswers((a) => ({
                          ...a,
                          translation: e.target.value,
                        }))
                      }
                      placeholder={
                        pack.translationPrompt.direction === "en-es"
                          ? t("study.training.translationPlaceholderEs")
                          : t("study.training.translationPlaceholderEn")
                      }
                    />
                  </div>
                )}

                {tab === "dictation" && pack && (
                  <div className="space-y-3">
                    <div className="w-full rounded-xl bg-muted/50 p-4">
                      <div className="flex justify-end">
                        <StudyRegenerateButton
                          loading={packLoading}
                          disabled={packLoading || playing}
                          onClick={() => void regeneratePack()}
                        />
                      </div>
                      <p className="mt-1 text-base text-muted-foreground">
                        {t("study.training.dictationHint")}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        className="h-14 flex-1 text-base"
                        onClick={playDictation}
                        disabled={playing}
                      >
                        <Play className="size-5" />
                        {playing
                          ? t("study.training.playing")
                          : t("study.training.playAudio")}
                      </Button>
                      <fieldset className="flex shrink-0 items-center rounded-lg border p-1">
                        <legend className="sr-only">
                          {t("study.training.speed")}
                        </legend>
                        {([1, 0.8] as const).map((rate) => (
                          <button
                            key={rate}
                            type="button"
                            aria-pressed={speed === rate}
                            onClick={() => setSpeed(rate)}
                            className={cn(
                              "min-h-11 rounded-md px-3 text-base font-medium tabular-nums",
                              speed === rate
                                ? "bg-primary text-primary-foreground"
                                : "text-muted-foreground",
                            )}
                          >
                            {rate}×
                          </button>
                        ))}
                      </fieldset>
                    </div>
                    <Textarea
                      id="study-answer"
                      className="min-h-24 text-base"
                      value={answers.dictation}
                      onKeyDown={submitOnEnter("dictation")}
                      onChange={(e) =>
                        setAnswers((a) => ({
                          ...a,
                          dictation: e.target.value,
                        }))
                      }
                      placeholder={t("study.training.dictationPlaceholder")}
                    />
                  </div>
                )}

                {tab === "speaking" && pack && (
                  <div className="flex flex-col items-center gap-4 text-center">
                    <p className="text-base text-muted-foreground">
                      {t("study.training.speakingSentence")}
                    </p>
                    <div className="w-full rounded-xl bg-muted/50 p-4">
                      <div className="flex justify-end">
                        <StudyRegenerateButton
                          loading={packLoading}
                          disabled={
                            packLoading || recording || busyTab === "speaking"
                          }
                          onClick={() => void regeneratePack()}
                        />
                      </div>
                      <p className="-mt-1 text-lg">“{pack.speakingSentence}”</p>
                    </div>
                    {recording && (
                      <p
                        role="status"
                        className="flex items-center gap-2 text-sm font-medium text-destructive tabular-nums"
                      >
                        <span className="relative flex size-2.5">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-destructive opacity-75" />
                          <span className="relative inline-flex size-2.5 rounded-full bg-destructive" />
                        </span>
                        {t("study.training.recordingTimer", {
                          time: formatDuration(recordingSeconds),
                        })}
                      </p>
                    )}
                    {busyTab === "speaking" && (
                      <p className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="size-4 animate-spin" />
                        {t("study.training.evaluating")}
                      </p>
                    )}
                    {speechError && (
                      <p
                        role="alert"
                        className="max-w-md text-sm text-destructive"
                      >
                        {speechError}
                      </p>
                    )}
                  </div>
                )}

                {packBlocking && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-background/40">
                    <Loader2 className="size-6 animate-spin text-muted-foreground" />
                  </div>
                )}
              </div>
            </div>
          </div>

          {activeResult ? (
            <StudyFeedbackPanel
              result={activeResult}
              userAnswer={tab === "speaking" ? (transcript ?? "") : undefined}
              correctAnswer={
                tab === "dictation" && pack
                  ? pack.dictationSentence
                  : tab === "speaking" && pack
                    ? pack.speakingSentence
                    : undefined
              }
              onRetry={retryCurrentStep}
              onContinue={continueFlow}
            />
          ) : (
            <footer className="shrink-0 border-t bg-background/95 px-4 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:rounded-xl md:border md:pb-3">
              <div className="mx-auto w-full max-w-2xl">
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-8 px-2 text-sm text-muted-foreground"
                    disabled={loadingWord || busyTab !== null || recording}
                    onClick={() => void goNext()}
                  >
                    {t("study.training.skipWord")}
                    <ArrowRight className="size-4" />
                  </Button>
                </div>
                {tab === "speaking" ? (
                  <Button
                    type="button"
                    variant={recording ? "destructive" : "default"}
                    className="h-12 w-full text-base"
                    disabled={!pack || packLoading || busyTab === "speaking"}
                    onClick={() =>
                      recording ? stopRecording() : void startRecording()
                    }
                  >
                    {recording ? (
                      <Square className="size-5" />
                    ) : (
                      <Mic className="size-5" />
                    )}
                    {recording
                      ? t("study.training.stopSpeaking")
                      : busyTab === "speaking"
                        ? t("study.training.evaluating")
                        : t("study.training.tapToSpeak")}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    className="h-12 w-full text-base"
                    disabled={!canSubmitTyped}
                    onClick={() => void submitTyped(tab)}
                  >
                    {busyTab === tab
                      ? t("study.training.evaluating")
                      : t("study.training.evaluate")}
                  </Button>
                )}
              </div>
            </footer>
          )}
        </>
      )}

      <StudySettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        categories={categories}
        category={category}
        onCategoryChange={changeCategory}
        level={level}
        onLevelChange={changeLevel}
        difficulty={difficulty}
        onDifficultyChange={changeDifficulty}
      />
    </div>
  );
}
