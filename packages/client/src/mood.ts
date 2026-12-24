import { Angry, Frown, Laugh, Meh, Smile } from "lucide-vue-next";
import type { Component } from "vue";

export type MoodLevel = 1 | 2 | 3 | 4 | 5;

export type MoodOption = {
  level: MoodLevel;
  label: string;
  icon: Component;
};

/** The five levels, worst first. */
export const MOODS: readonly MoodOption[] = [
  { level: 1, label: "Rough", icon: Angry },
  { level: 2, label: "Low", icon: Frown },
  { level: 3, label: "Okay", icon: Meh },
  { level: 4, label: "Good", icon: Smile },
  { level: 5, label: "Great", icon: Laugh },
];

export const moodLabel = (level: MoodLevel): string => {
  return MOODS[level - 1]!.label;
};

/** The level in a decrypted mood value, "1" to "5". Anything else throws. */
export const parseMood = (value: string): MoodLevel => {
  const mood = MOODS.find((option) => String(option.level) === value);
  if (mood === undefined) throw new Error("Unreadable mood");

  return mood.level;
};
