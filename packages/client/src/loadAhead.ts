import { DateTime } from "luxon";

import { useBucketList } from "./composables/useBucketList";
import { useEntries } from "./composables/useEntries";
import { useEvents } from "./composables/useEvents";
import { useHabits } from "./composables/useHabits";
import { useLessons } from "./composables/useLessons";
import { useNotes } from "./composables/useNotes";
import { useNotifications } from "./composables/useNotifications";
import {
  heldImage,
  imageOf,
  imagesArrived,
  keepImages,
  photoLists,
} from "./composables/usePhotos";
import { usePromptBank } from "./composables/usePromptBank";
import { answerLists } from "./composables/usePromptResponses";
import { recordingLists } from "./composables/useRecordings";
import { useTasks } from "./composables/useTasks";
import { useWeekNotes } from "./composables/useWeekNotes";
import { unreachable, whenQuiet } from "./connection";
import { onForget } from "./memory";

// How many days on each side of the one shown, for their lists and their images.
const LIST_DAYS = 3;
const IMAGE_DAYS = 1;

/** A `YYYY-MM-DD` day on screen, and today's date. */
export type ShownDay = { date: string; today: string };

/** The days up to `reach` from the shown one, nearest first, none to come. */
export const daysAround = (
  { date, today }: ShownDay,
  reach: number,
): string[] => {
  const shown = DateTime.fromISO(date, { zone: "utc" });
  const days = Array.from({ length: reach }, (_, i) => i + 1).flatMap((far) => [
    shown.minus({ days: far }).toISODate()!,
    shown.plus({ days: far }).toISODate()!,
  ]);

  return days.filter((day) => day <= today);
};

// ============= The walk =============

// The walk running: a later one ends it.
let walk = 0;
onForget(() => (walk += 1));

// Waits for the screen's own requests. False once this walk has ended.
const takeTurn = async (mine: number): Promise<boolean> => {
  await imagesArrived();
  await whenQuiet();

  return mine === walk && !unreachable.value;
};

// The lists every screen shares, those not loaded yet, one at a time.
const loadSharedLists = async (mine: number): Promise<boolean> => {
  const tasks = useTasks();
  const habits = useHabits();
  const notifications = useNotifications();
  const events = useEvents();
  const bucket = useBucketList();
  const bank = usePromptBank();
  const notes = useNotes();
  const lessons = useLessons();
  const weekNotes = useWeekNotes();
  const lists = [
    { loaded: tasks.loaded, ask: tasks.loadTasks },
    { loaded: habits.loaded, ask: habits.loadHabits },
    { loaded: notifications.loaded, ask: notifications.loadNotifications },
    { loaded: events.loaded, ask: events.loadEvents },
    { loaded: bucket.loaded, ask: bucket.loadBucketList },
    { loaded: bank.loaded, ask: bank.askForBank },
    { loaded: notes.loaded, ask: notes.loadNotes },
    { loaded: lessons.loaded, ask: lessons.loadLessons },
    { loaded: weekNotes.loaded, ask: weekNotes.askForWeekNotes },
  ];

  for (const { loaded, ask } of lists) {
    if (loaded.value) continue;
    if (!(await takeTurn(mine))) return false;

    // A screen can have loaded it during the wait.
    // The screen that shows it asks again, and says so.
    if (!loaded.value) await ask().catch(() => {});
  }

  return true;
};

const entryIdsOf = (days: string[]): string[] => {
  const { findEntry } = useEntries();

  return days.flatMap((day) => findEntry(day)?.id ?? []);
};

// Each day's three lists, those not in memory.
const loadDayLists = async (
  mine: number,
  entryIds: string[],
): Promise<boolean> => {
  for (const entryId of entryIds) {
    const missing = [answerLists, recordingLists, photoLists].filter(
      (lists) => !lists.isLoaded(entryId),
    );
    if (missing.length === 0) continue;
    if (!(await takeTurn(mine))) return false;

    await Promise.allSettled(missing.map((lists) => lists.ask(entryId)));
  }

  return true;
};

const loadImages = async (
  mine: number,
  entryIds: string[],
): Promise<boolean> => {
  const photos = entryIds.flatMap((id) => photoLists.listOf(id));

  for (const { id } of photos) {
    if (heldImage(id)) continue;
    if (!(await takeTurn(mine))) return false;

    await imageOf(id).catch(() => {});
  }

  return true;
};

const loadDaysAround = async (mine: number, day: ShownDay): Promise<void> => {
  const near = entryIdsOf(daysAround(day, IMAGE_DAYS));
  const all = entryIdsOf(daysAround(day, LIST_DAYS));

  const imaged = [...entryIdsOf([day.date]), ...near];
  const kept = imaged.flatMap((id) => photoLists.listOf(id));
  keepImages(new Set(kept.map((photo) => photo.id)));

  if (!(await loadDayLists(mine, near))) return;
  if (!(await loadImages(mine, near))) return;

  await loadDayLists(
    mine,
    all.filter((id) => !near.includes(id)),
  );
};

/**
 * Loads what may be opened next into memory, while nothing else is asked for:
 * the shared lists, then what the days around `day` hold. Stores nothing and
 * says nothing when it fails. A later call takes over from an earlier one.
 */
export const loadAhead = async (day?: ShownDay): Promise<void> => {
  const mine = ++walk;

  if (!(await loadSharedLists(mine))) return;
  if (day) await loadDaysAround(mine, day);
};
