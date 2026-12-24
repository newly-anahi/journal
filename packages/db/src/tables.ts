import { AppUser, BucketListCompletion, BucketListItem, BucketListTag, Entry, Habit, HabitCompletion, Mood, PiquedHead, Prompt, PromptGroup, PromptResponse, Recording, Tag, Task, WeekNote } from "./postgres.js";

import { TableBuilder } from "@piqued/client";
export const PiquedHeadTable = new TableBuilder<typeof PiquedHead.spec, PiquedHead.t, "_piqued_head">("_piqued_head", PiquedHead.spec);
export const AppUserTable = new TableBuilder<typeof AppUser.spec, AppUser.t, "app_user">("app_user", AppUser.spec);
export const BucketListCompletionTable = new TableBuilder<typeof BucketListCompletion.spec, BucketListCompletion.t, "bucket_list_completion">("bucket_list_completion", BucketListCompletion.spec);
export const BucketListItemTable = new TableBuilder<typeof BucketListItem.spec, BucketListItem.t, "bucket_list_item">("bucket_list_item", BucketListItem.spec);
export const BucketListTagTable = new TableBuilder<typeof BucketListTag.spec, BucketListTag.t, "bucket_list_tag">("bucket_list_tag", BucketListTag.spec);
export const EntryTable = new TableBuilder<typeof Entry.spec, Entry.t, "entry">("entry", Entry.spec);
export const HabitTable = new TableBuilder<typeof Habit.spec, Habit.t, "habit">("habit", Habit.spec);
export const HabitCompletionTable = new TableBuilder<typeof HabitCompletion.spec, HabitCompletion.t, "habit_completion">("habit_completion", HabitCompletion.spec);
export const MoodTable = new TableBuilder<typeof Mood.spec, Mood.t, "mood">("mood", Mood.spec);
export const PromptTable = new TableBuilder<typeof Prompt.spec, Prompt.t, "prompt">("prompt", Prompt.spec);
export const PromptGroupTable = new TableBuilder<typeof PromptGroup.spec, PromptGroup.t, "prompt_group">("prompt_group", PromptGroup.spec);
export const PromptResponseTable = new TableBuilder<typeof PromptResponse.spec, PromptResponse.t, "prompt_response">("prompt_response", PromptResponse.spec);
export const RecordingTable = new TableBuilder<typeof Recording.spec, Recording.t, "recording">("recording", Recording.spec);
export const TagTable = new TableBuilder<typeof Tag.spec, Tag.t, "tag">("tag", Tag.spec);
export const TaskTable = new TableBuilder<typeof Task.spec, Task.t, "task">("task", Task.spec);
export const WeekNoteTable = new TableBuilder<typeof WeekNote.spec, WeekNote.t, "week_note">("week_note", WeekNote.spec);
