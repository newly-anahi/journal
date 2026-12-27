<script setup lang="ts">
import { AddRow } from "@journal/ui-common";
import { computed, ref } from "vue";

import type { Habit } from "../api";
import { useHabits } from "../composables/useHabits";
import { useHeld } from "../composables/useHeld";
import { useSectionLoad } from "../composables/useSectionLoad";
import { dayHabits } from "../dayHabits";
import { sortHabits } from "../sort";
import HabitDialog from "./HabitDialog.vue";
import PhoneDaySection from "./PhoneDaySection.vue";
import PhoneHabitRow from "./PhoneHabitRow.vue";

// A day's "Habits", each with its week.
const props = defineProps<{ date: string; today: string; ready: boolean }>();

const emit = defineEmits<{ settled: [] }>();

const { habits, loaded, loadHabits } = useHabits();
const { failure, retry } = useSectionLoad(loaded, loadHabits, () =>
  emit("settled"),
);

const rows = computed(() =>
  dayHabits(sortHabits(habits.value), props.date, props.today),
);
const hasActiveHabit = computed(() => habits.value.some((h) => h.active));
// Today those that can't wait come first, apart. Another day has none.
const groups = computed(() => {
  const all = [
    { name: "Needed today", rows: rows.value.filter((row) => row.cantWait) },
    { name: "Can wait", rows: rows.value.filter((row) => !row.cantWait) },
  ];

  return all.filter((group) => group.rows.length > 0);
});
// A lone group is just the list, and isn't named.
const isSplit = computed(() => groups.value.length > 1);

const { today: now, ids: held, isAnyShown, show, toggle } = useHeld();
// Past midnight this screen is no longer today's.
const onToday = computed(() => props.date === now.value);
show(() => {
  if (!onToday.value) return [];

  const open = rows.value.filter((row) => !row.done && row.habit.active);
  return open.map((row) => row.habit.id);
});

const adding = ref(false);
// The habit as opened: one deleted meanwhile keeps its dialog.
const opened = ref<Habit | null>(null);
</script>

<template>
  <div class="phone-day-habits">
    <PhoneDaySection
      title="Habits"
      all="All habits"
      list="habits"
      :is-today="date === today"
      :ready="ready"
      :is-empty="rows.length === 0"
      :failure="failure === null ? null : `Habits didn't load: ${failure}`"
      :retry="retry"
    >
      <AddRow
        v-if="rows.length === 0 && !hasActiveHabit"
        label="Add a habit"
        @add="adding = true"
      />
      <p v-else-if="rows.length === 0" class="empty">All done this week</p>
      <template v-else>
        <div
          v-for="group in groups"
          :key="group.name"
          class="group"
          :role="isSplit ? 'group' : undefined"
          :aria-label="isSplit ? group.name : undefined"
        >
          <PhoneHabitRow
            v-for="row in group.rows"
            :key="row.habit.id"
            :habit="row.habit"
            :date="date"
            :done="row.done"
            week
            :holdable="onToday"
            :held="onToday && held.has(row.habit.id)"
            :quiet="onToday && isAnyShown"
            @open="opened = row.habit"
            @hold="toggle(row.habit.id)"
          />
        </div>
      </template>
    </PhoneDaySection>

    <HabitDialog v-if="adding" @close="adding = false" />
    <HabitDialog
      v-if="opened"
      :key="opened.id"
      :habit="opened"
      show-weeks
      @close="opened = null"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.empty {
  @include p.note;
  margin: 0;
  padding-block: 0.75rem;
}
// The card divides its own children only, so the rows are divided here.
.group > :not(:last-child) {
  border-bottom: 1px solid var(--color-border-soft);
}
// Two groups have a gap between them, and no line.
.phone-day-habits .group:not(:last-child) {
  margin-bottom: 1rem;
  border-bottom: none;
}
</style>
