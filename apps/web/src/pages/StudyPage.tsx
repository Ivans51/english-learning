import { useAuth } from "@clerk/react";
import type {
  AiEvaluation,
  ExplanationLanguage,
  Level,
  StudyDifficulty,
  StudyMode,
  StudyPack,
  Word,
  WordStatus,
} from "@english-learning/shared";
import { STUDY_PASS_AVERAGE, studyAverage } from "@english-learning/shared";
import { useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  BookOpen,
  Check,
  Circle,
  Headphones,
  Languages,
  Loader2,
  Mic,
  Play,
  RefreshCw,
  Shuffle,
  Square,
  Volume2,
} from "lucide-react";
import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useCategories } from "@/features/categories/hooks/useCategories";
import { fetchSpeech } from "@/features/practice/practice.api";
import {
  evaluateExercise,
  evaluateSpeech,
  getRandomStudyWords,
  getStudyPack,
  setStudyStatus,
} from "@/features/study/study.api";
import { CategorySelect } from "@/features/words/components/CategorySelect";
import type { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

const MODES: StudyMode[] = [
  "definition",
  "translation",
  "dictation",
  "speaking",
];
const LEVELS: Level[] = ["A1", "A2", "B1", "B2", "C1", "C2"];
/** AI generation difficulty (independent from the word CEFR level filter). */
const DIFFICULTIES: Array<{ value: StudyDifficulty; labelKey: string }> = [
  { value: "beginner", labelKey: "study.training.difficultyBeginner" },
  { value: "intermediate", labelKey: "study.training.difficultyIntermediate" },
  { value: "hard", labelKey: "study.training.difficultyHard" },
];
const TAB_ICONS: Record<StudyMode, typeof BookOpen> = {
  definition: BookOpen,
  translation: Languages,
  dictation: Headphones,
  speaking: Mic,
};
type Scores = Record<StudyMode, number>;
type Results = Partial<Record<StudyMode, AiEvaluation>>;

/**
 * Training view (replaces StudySheet): one word, four AI-graded tabs.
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
  const [answers, setAnswers] = useState<Record<StudyMode, string>>({
    definition: "",
    translation: "",
    dictation: "",
    speaking: "",
  });
  const [results, setResults] = useState<Results>({});
  const [busyTab, setBusyTab] = useState<StudyMode | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);

  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 0.8>(1);
  const [speakingWord, setSpeakingWord] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const seenRef = useRef<string[]>([]);
  const startedRef = useRef(false);

  const word = queue[index];
  const doneCount = MODES.filter((m) => results[m]).length;
  const allScored = doneCount === 4;
  const scores: Scores | null = allScored
    ? {
        definition: results.definition?.score ?? 0,
        translation: results.translation?.score ?? 0,
        dictation: results.dictation?.score ?? 0,
        speaking: results.speaking?.score ?? 0,
      }
    : null;
  const average = scores ? studyAverage(scores) : null;
  // Live average over all 4 tabs (unattempted count as 0) — the same formula
  // completion uses, shown in the header box as tabs get scored.
  const currentAverage = studyAverage({
    definition: results.definition?.score ?? 0,
    translation: results.translation?.score ?? 0,
    dictation: results.dictation?.score ?? 0,
    speaking: results.speaking?.score ?? 0,
  });
  const canComplete =
    !!scores && average !== null && average >= STUDY_PASS_AVERAGE;
  const isMastered = word?.progress?.status === "mastered";
  // Circle toggle only enables once the 4-tab average reaches 60;
  // unmarking an already-mastered word stays available.
  const canMarkMastered = isMastered || canComplete;
  // Difficulty selector forwarded to AI generation/evaluation. It is
  // independent from the word level filter above (which only picks words);
  // omitted server-side, the prompt falls back to the profile level.

  const resetTabs = useCallback(() => {
    setAnswers({
      definition: "",
      translation: "",
      dictation: "",
      speaking: "",
    });
    setResults({});
    setTab("definition");
    setTranscript(null);
    setSpeed(1);
    setPack(null);
    setPackError(null);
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

  // Autofocus the active typed answer when the word, tab or difficulty
  // changes, and whenever a fresh pack arrives (the textarea only renders
  // once the pack is in, so the first focus attempt would miss it).
  // biome-ignore lint/correctness/useExhaustiveDependencies: tab/word/difficulty/pack are intentional triggers, not all used inside
  useEffect(() => {
    if (tab === "speaking") return;
    document.getElementById("study-answer")?.focus({ preventScroll: true });
  }, [tab, word?.id, difficulty, pack]);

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
   * above), so pack-dependent tabs (translation/dictation/speaking) reset;
   * the definition tab (word term only) keeps its answer.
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
    // Refocus the typed input right away — inside the click gesture so
    // mobile browsers also open the keyboard; the effect above re-focuses
    // again once the regenerated pack renders.
    if (tab !== "speaking") {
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
    setTranscript(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => {
          track.stop();
        });
        setRecording(false);
        void (async () => {
          if (!word || !pack) return;
          setBusyTab("speaking");
          try {
            const blob = new Blob(chunksRef.current, {
              type: recorder.mimeType || "audio/webm",
            });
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
            setPackError(
              (err as ApiError).message ?? t("study.training.packError"),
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
      setPackError(t("study.speechError"));
    }
  };

  /** "I know this word" toggle in the header box: mastered ⇄ new. */
  const toggleMastered = async () => {
    if (!word || statusBusy || !canMarkMastered) return;
    const next: WordStatus = isMastered ? "new" : "mastered";
    setStatusBusy(true);
    setPackError(null);
    try {
      const updated = await setStudyStatus(word.id, next, await getToken());
      setQueue((q) => q.map((w) => (w.id === updated.id ? updated : w)));
      void queryClient.invalidateQueries({ queryKey: ["words"] });
    } catch (err) {
      setPackError((err as ApiError).message ?? t("study.training.packError"));
    } finally {
      setStatusBusy(false);
    }
  };

  const activeResult = results[tab];

  return (
    <div className="space-y-4 pb-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-3xl font-bold tracking-tight">
            {t("study.training.title")}
          </h2>
          {!allScored ? (
            <p className="text-base text-muted-foreground">
              {t("study.training.needAllTabs")}
            </p>
          ) : average !== null && average < STUDY_PASS_AVERAGE ? (
            <p className="text-base text-muted-foreground">
              {t("study.training.belowPass", { avg: average })}
            </p>
          ) : null}
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-11 shrink-0 text-base"
          onClick={() => void goNext()}
          disabled={loadingWord || !word}
        >
          <Shuffle className="size-4" />
          {t("study.training.nextWord")}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <CategorySelect
          categories={categories}
          value={category}
          onChange={changeCategory}
        />
        <select
          value={level}
          onChange={(e) => changeLevel(e.target.value as Level | "all")}
          aria-label={t("study.training.levelAria")}
          className="h-12 w-full rounded-lg border bg-background px-3 text-base"
        >
          <option value="all">{t("study.training.allLevels")}</option>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
      </div>

      <fieldset>
        <legend className="mb-1.5 text-sm text-muted-foreground">
          {t("study.training.difficulty")}
        </legend>
        <div className="grid grid-cols-3 gap-2">
          {DIFFICULTIES.map(({ value, labelKey }) => (
            <Button
              key={value}
              type="button"
              variant={difficulty === value ? "default" : "outline"}
              className="h-11 text-base"
              aria-pressed={difficulty === value}
              onClick={() => changeDifficulty(value)}
            >
              {t(labelKey)}
            </Button>
          ))}
        </div>
      </fieldset>

      {error && (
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
      )}

      {loadingWord && !word ? (
        <p className="text-base text-muted-foreground">
          {t("study.training.loadingWord")}
        </p>
      ) : !word ? (
        !error && (
          <p className="text-base text-muted-foreground">
            {t("study.training.noWords")}
          </p>
        )
      ) : (
        <div className="relative">
          <div
            className={cn(
              "space-y-4 transition",
              packLoading && "pointer-events-none select-none blur-[2px]",
            )}
          >
            <Card size="sm" className="text-base">
              <CardContent className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="break-words text-2xl font-semibold">
                      {word.term}
                    </p>
                    <p className="break-words text-sm text-muted-foreground">
                      {word.phonetic}
                      {word.phonetic && word.level ? " · " : ""}
                      {word.level}
                      {word.level && word.category ? " · " : ""}
                      {word.category?.name}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center justify-end gap-1">
                    <span
                      className={cn(
                        "shrink-0 text-sm font-medium whitespace-nowrap tabular-nums",
                        currentAverage >= STUDY_PASS_AVERAGE
                          ? "text-emerald-500"
                          : "text-foreground",
                      )}
                    >
                      {t("study.training.average")}:{" "}
                      {t("study.training.scoreOf", { score: currentAverage })}
                    </span>
                    <div className="flex shrink-0 flex-col items-center gap-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-10 shrink-0"
                        aria-pressed={isMastered}
                        aria-label={t(
                          isMastered
                            ? "study.training.unmarkMastered"
                            : "study.training.markMastered",
                        )}
                        title={t(
                          isMastered
                            ? "study.training.unmarkMastered"
                            : "study.training.markMastered",
                        )}
                        disabled={statusBusy || !canMarkMastered}
                        onClick={() => void toggleMastered()}
                      >
                        {isMastered ? (
                          <BadgeCheck className="size-5 text-emerald-500" />
                        ) : (
                          <Circle className="size-5 text-muted-foreground" />
                        )}
                      </Button>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-10"
                      aria-label={t("study.training.listenWord", {
                        term: word.term,
                      })}
                      disabled={speakingWord}
                      onClick={() => {
                        setSpeakingWord(true);
                        void playText(word.term, 1, () =>
                          setSpeakingWord(false),
                        );
                      }}
                    >
                      <Volume2
                        className={cn(
                          "size-5",
                          speakingWord && "animate-pulse",
                        )}
                      />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div
              role="tablist"
              aria-label={t("study.training.title")}
              className="grid grid-cols-4 gap-1 rounded-lg border bg-muted/50 p-1"
            >
              {MODES.map((mode) => {
                const Icon = TAB_ICONS[mode];
                const result = results[mode];
                const active = tab === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(mode)}
                    className={cn(
                      "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-md px-1 text-xs font-medium transition sm:text-sm",
                      active
                        ? "bg-background text-foreground shadow-xs ring-1 ring-foreground/10"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span className="flex items-center gap-1">
                      <Icon className="size-4" />
                      {t(`study.training.tabs.${mode}`)}
                    </span>
                    {result ? (
                      <span
                        className={cn(
                          "flex items-center gap-0.5 text-[11px] tabular-nums",
                          result.isCorrect
                            ? "text-emerald-600"
                            : "text-destructive",
                        )}
                      >
                        <Check className="size-3" />
                        {result.score}
                      </span>
                    ) : (
                      <span className="flex items-center gap-0.5 text-[11px] tabular-nums text-muted-foreground">
                        0
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {packError && (
              <p className="text-base text-destructive">{packError}</p>
            )}

            {tab === "definition" && (
              <div className="space-y-3">
                <p className="text-lg font-medium">
                  {t("study.training.definitionPrompt", { term: word.term })}
                </p>
                <Textarea
                  id="study-answer"
                  className="min-h-20 text-base"
                  value={answers.definition}
                  onKeyDown={submitOnEnter("definition")}
                  onChange={(e) =>
                    setAnswers((a) => ({ ...a, definition: e.target.value }))
                  }
                  placeholder={t("study.training.definitionPlaceholder")}
                />
                <EvaluateButton
                  disabled={!answers.definition.trim() || busyTab !== null}
                  busy={busyTab === "definition"}
                  onClick={() => void submitTyped("definition")}
                  t={t}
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
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="size-11 shrink-0 border-amber-600/50 dark:border-amber-400/50"
                    aria-label={t("study.training.regenerate")}
                    title={t("study.training.regenerate")}
                    onClick={() => void regeneratePack()}
                    disabled={packLoading}
                  >
                    <RefreshCw
                      className={cn(
                        "size-5 text-amber-600 dark:text-amber-400",
                        packLoading && "animate-spin",
                      )}
                    />
                  </Button>
                  <p className="flex-1 rounded-lg bg-muted/50 p-3 text-lg">
                    “{pack.translationPrompt.sentence}”
                  </p>
                </div>
                <Textarea
                  id="study-answer"
                  className="min-h-20 text-base"
                  value={answers.translation}
                  onKeyDown={submitOnEnter("translation")}
                  onChange={(e) =>
                    setAnswers((a) => ({ ...a, translation: e.target.value }))
                  }
                  placeholder={
                    pack.translationPrompt.direction === "en-es"
                      ? t("study.training.translationPlaceholderEs")
                      : t("study.training.translationPlaceholderEn")
                  }
                />
                <EvaluateButton
                  disabled={!answers.translation.trim() || busyTab !== null}
                  busy={busyTab === "translation"}
                  onClick={() => void submitTyped("translation")}
                  t={t}
                />
              </div>
            )}

            {tab === "dictation" && pack && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="size-11 shrink-0 border-amber-600/50 dark:border-amber-400/50"
                    aria-label={t("study.training.regenerate")}
                    title={t("study.training.regenerate")}
                    onClick={() => void regeneratePack()}
                    disabled={packLoading || playing}
                  >
                    <RefreshCw
                      className={cn(
                        "size-5 text-amber-600 dark:text-amber-400",
                        packLoading && "animate-spin",
                      )}
                    />
                  </Button>
                  <p className="flex-1 text-base text-muted-foreground">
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
                  className="min-h-20 text-base"
                  value={answers.dictation}
                  onKeyDown={submitOnEnter("dictation")}
                  onChange={(e) =>
                    setAnswers((a) => ({ ...a, dictation: e.target.value }))
                  }
                  placeholder={t("study.training.dictationPlaceholder")}
                />
                <EvaluateButton
                  disabled={!answers.dictation.trim() || busyTab !== null}
                  busy={busyTab === "dictation"}
                  onClick={() => void submitTyped("dictation")}
                  t={t}
                />
              </div>
            )}

            {tab === "speaking" && pack && (
              <div className="space-y-3">
                <p className="text-base text-muted-foreground">
                  {t("study.training.speakingSentence")}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="size-11 shrink-0 border-amber-600/50 dark:border-amber-400/50"
                    aria-label={t("study.training.regenerate")}
                    title={t("study.training.regenerate")}
                    onClick={() => void regeneratePack()}
                    disabled={
                      packLoading || recording || busyTab === "speaking"
                    }
                  >
                    <RefreshCw
                      className={cn(
                        "size-5 text-amber-600 dark:text-amber-400",
                        packLoading && "animate-spin",
                      )}
                    />
                  </Button>
                  <p className="flex-1 rounded-lg bg-muted/50 p-3 text-lg">
                    “{pack.speakingSentence}”
                  </p>
                </div>
                <Button
                  type="button"
                  variant={recording ? "destructive" : "outline"}
                  className="h-16 w-full text-lg"
                  disabled={busyTab === "speaking"}
                  onClick={() =>
                    recording
                      ? recorderRef.current?.stop()
                      : void startRecording()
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
                {transcript !== null && (
                  <p className="text-base">
                    <span className="font-medium">
                      {t("study.training.heard")}
                    </span>{" "}
                    “{transcript || "…"}”
                  </p>
                )}
              </div>
            )}

            {activeResult && (
              <div
                className={cn(
                  "space-y-1 rounded-lg border p-3",
                  activeResult.isCorrect
                    ? "border-emerald-500/40 bg-emerald-500/10"
                    : "border-destructive/40 bg-destructive/10",
                )}
              >
                <p className="flex items-center gap-2 text-base font-semibold">
                  {activeResult.isCorrect ? (
                    <>
                      <Check className="size-5 text-emerald-600" />
                      {t("study.training.correct")}
                    </>
                  ) : (
                    t("study.training.incorrect")
                  )}
                  <span className="tabular-nums">
                    {t("study.training.scoreOf", { score: activeResult.score })}
                  </span>
                </p>
                <p className="text-base text-muted-foreground">
                  {activeResult.explanation}
                </p>
              </div>
            )}
          </div>
          {packLoading && (
            <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-background/40">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function EvaluateButton({
  disabled,
  busy,
  onClick,
  t,
}: {
  disabled: boolean;
  busy: boolean;
  onClick: () => void;
  t: (key: string) => string;
}) {
  return (
    <Button
      type="button"
      className="h-12 w-full text-base"
      disabled={disabled}
      onClick={onClick}
    >
      {busy ? t("study.training.evaluating") : t("study.training.evaluate")}
    </Button>
  );
}
