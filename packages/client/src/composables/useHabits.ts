import { ref } from "vue";

import {
  api,
  type CreateHabitBody,
  type Habit,
  type UpdateHabitBody,
} from "../api";
import { createDrafts } from "../drafts";
import { isGone } from "../errors";
import { createReload, createSharedLoad } from "../reload";

// Module-level singleton: every screen shares one list.
const habits = ref<Habit[]>([]);
const loaded = ref(false);

async function fetchHabits() {
  habits.value = await api.habit.list();
  loaded.value = true;
}

const loadHabits = createSharedLoad(fetchHabits);

const refreshHabits = createReload(habits, () => api.habit.list());

async function reloadHabits() {
  if (loaded.value) await refreshHabits();
  else await loadHabits();
}

async function createHabit(body: CreateHabitBody) {
  const created = await api.habit.create(body);
  // A reload, or an earlier send, may have listed it.
  const index = habits.value.findIndex((h) => h.id === created.id);
  if (index === -1) habits.value.push(created);
  else habits.value[index] = created;

  return created;
}

async function updateHabit(id: string, body: UpdateHabitBody) {
  const updated = await api.habit.update(id, body);
  const index = habits.value.findIndex((h) => h.id === id);
  if (index !== -1) habits.value[index] = updated;
}

async function removeHabit(id: string) {
  await api.habit.remove(id);
  const ticks = habitTicks.keys().filter((key) => key.startsWith(`${id}/`));
  ticks.forEach(habitTicks.discard);
  habits.value = habits.value.filter((h) => h.id !== id);
}

async function markHabitDone(id: string, date: string) {
  await api.habit.markDone(id, date);
  const habit = habits.value.find((h) => h.id === id);
  if (habit && !habit.done_dates.includes(date)) {
    habit.done_dates = [...habit.done_dates, date].sort();
  }
}

async function unmarkHabitDone(id: string, date: string) {
  await api.habit.unmarkDone(id, date);
  const habit = habits.value.find((h) => h.id === id);
  if (habit) habit.done_dates = habit.done_dates.filter((d) => d !== date);
}

/** Each tick until the server has it, by `habitId/date`. */
export const habitTicks = createDrafts<boolean>(async (key, done) => {
  const [id, date] = key.split("/") as [string, string];
  try {
    await (done ? markHabitDone(id, date) : unmarkHabitDone(id, date));
  } catch (e) {
    if (!isGone(e)) throw e;

    // Deleted elsewhere: the tick is dropped.
    await refreshHabits();
  }
}, "changes");

export function useHabits() {
  return {
    habits,
    loaded,
    loadHabits,
    reloadHabits,
    createHabit,
    updateHabit,
    removeHabit,
  };
}
