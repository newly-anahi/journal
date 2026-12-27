<script setup lang="ts">
import { AddRow, Section } from "@journal/ui-common";
import { computed, ref } from "vue";

import type { Habit } from "../api";
import { useHabits } from "../composables/useHabits";
import { useSectionLoad } from "../composables/useSectionLoad";
import { useToday } from "../composables/useToday";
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
// Today those that can't wait have a card first. Another day has none.
const needed = computed(() => rows.value.filter((row) => row.cantWait));
const canWait = computed(() => rows.value.filter((row) => !row.cantWait));
// Two cards only once rows show and there are some of each.
const isSplit = computed(
  () =>
    props.ready &&
    failure.value === null &&
    needed.value.length > 0 &&
    canWait.value.length > 0,
);
const firstRows = computed(() => (isSplit.value ? needed.value : rows.value));

// Read as the day goes: past midnight nothing here can be held.
const currentDay = useToday();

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
      :aria-label="isSplit ? 'Needed today' : undefined"
    >
      <AddRow
        v-if="rows.length === 0 && !hasActiveHabit"
        label="Add a habit"
        @add="adding = true"
      />
      <p v-else-if="rows.length === 0" class="empty">All done this week</p>
      <template v-else>
        <PhoneHabitRow
          v-for="row in firstRows"
          :key="row.habit.id"
          :habit="row.habit"
          :date="date"
          :done="row.done"
          week
          :holdable="date === currentDay"
          @open="opened = row.habit"
        />
      </template>
    </PhoneDaySection>
    <Section v-if="isSplit" class="can-wait" aria-label="Can wait">
      <PhoneHabitRow
        v-for="row in canWait"
        :key="row.habit.id"
        :habit="row.habit"
        :date="date"
        :done="row.done"
        week
        :holdable="date === currentDay"
        @open="opened = row.habit"
      />
    </Section>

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
.can-wait {
  margin-top: 1rem;
}
</style>
