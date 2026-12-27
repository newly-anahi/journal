export { closePool, smartClient, upgrade } from "./client.js";
export * from "./tables.js";

// Row types of the generated tables: `Entry.t` is a whole `entry` row.
export type {
  Block,
  BucketListCompletion,
  BucketListItem,
  Entry,
  Habit,
  HabitCompletion,
  HabitWeek,
  Lesson,
  Mood,
  Note,
  Notification,
  NotificationHabit,
  Photo,
  Prompt,
  PromptGroup,
  PromptResponse,
  Recording,
  Task,
  Week,
} from "./postgres.js";

// Re-exported so consumers needn't depend on @piqued/client.
export { cast, Delete, Insert, Op, Select, Update } from "@piqued/client";
export type { SmartClient } from "@piqued/client";
