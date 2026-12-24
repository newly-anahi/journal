import { ref } from "vue";

import {
  api,
  type CreateHabitBody,
  type Habit,
  type UpdateHabitBody,
} from "../api";

// Module-level singleton: every HabitList shares one list.
const habits = ref<Habit[]>([]);
const loaded = ref(false);

async function loadHabits() {
  habits.value = await api.habit.list();
  loaded.value = true;
}

async function createHabit(body: CreateHabitBody) {
  const created = await api.habit.create(body);
  habits.value.push(created);
}

async function updateHabit(id: string, body: UpdateHabitBody) {
  const updated = await api.habit.update(id, body);
  const index = habits.value.findIndex((h) => h.id === id);
  if (index !== -1) habits.value[index] = updated;
}

async function removeHabit(id: string) {
  await api.habit.remove(id);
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

export function useHabits() {
  return {
    habits,
    loaded,
    loadHabits,
    createHabit,
    updateHabit,
    removeHabit,
    markHabitDone,
    unmarkHabitDone,
  };
}
