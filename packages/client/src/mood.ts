export type MoodLevel = 1 | 2 | 3 | 4 | 5;

export type MoodOption = {
  level: MoodLevel;
  label: string;
};

/** The five levels, worst first. */
export const MOODS: readonly MoodOption[] = [
  { level: 1, label: "Rough" },
  { level: 2, label: "Low" },
  { level: 3, label: "Okay" },
  { level: 4, label: "Good" },
  { level: 5, label: "Great" },
];

/** The level in a decrypted mood value, "1" to "5". Anything else throws. */
export const parseMood = (value: string): MoodLevel => {
  const mood = MOODS.find((option) => String(option.level) === value);
  if (mood === undefined) throw new Error("Unreadable mood");

  return mood.level;
};
