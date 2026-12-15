import type {
  Level,
  StudyDifficulty,
  StudyMode,
} from "@english-learning/shared";
import { BookOpen, Headphones, Languages, Mic } from "lucide-react";

export const MODES: StudyMode[] = [
  "definition",
  "translation",
  "dictation",
  "speaking",
];
export const LEVELS: Level[] = ["A1", "A2", "B1", "B2", "C1", "C2"];
/** AI generation difficulty (independent from the word CEFR level filter). */
export const DIFFICULTIES: Array<{ value: StudyDifficulty; labelKey: string }> =
  [
    { value: "beginner", labelKey: "study.training.difficultyBeginner" },
    {
      value: "intermediate",
      labelKey: "study.training.difficultyIntermediate",
    },
    { value: "hard", labelKey: "study.training.difficultyHard" },
  ];
export const TAB_ICONS: Record<StudyMode, typeof BookOpen> = {
  definition: BookOpen,
  translation: Languages,
  dictation: Headphones,
  speaking: Mic,
};

export type Scores = Record<StudyMode, number>;
