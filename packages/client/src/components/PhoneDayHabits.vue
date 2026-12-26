<script setup lang="ts">
import { AddRow, Section } from "@journal/ui-common";
import { computed, ref } from "vue";

import type { Habit } from "../api";
import { useHabits } from "../composables/useHabits";
import { useSectionLoad } from "../composables/useSectionLoad";
import { dayHabits } from "../dayHabits";
import { sortHabits } from "../sort";
import HabitDialog from "./HabitDialog.vue";
import PhoneHabitRow from "./PhoneHabitRow.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";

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

const adding = ref(false);
// The habit as opened: one deleted meanwhile keeps its dialog.
const opened = ref<Habit | null>(null);
</script>

<template>
  <div class="phone-day-habits">
    <Section title="Habits">
      <template v-if="date === today" #link>
        <RouterLink
          :to="{
            name: 'phone-lists',
            query: { list: 'habits', from: 'day' },
          }"
          class="link"
        >
          All habits
        </RouterLink>
      </template>
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="failure !== null"
          :message="`Habits didn't load: ${failure}`"
          :retry="retry"
        />
        <AddRow
          v-else-if="rows.length === 0 && !hasActiveHabit"
          label="Add a habit"
          @add="adding = true"
        />
        <p v-else-if="rows.length === 0" class="empty">All done this week</p>
        <template v-else>
          <PhoneHabitRow
            v-for="row in rows"
            :key="row.habit.id"
            :habit="row.habit"
            :date="date"
            :done="row.done"
            week
            @open="opened = row.habit"
          />
        </template>
      </template>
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

.link {
  @include p.link;
}
.empty {
  @include p.note;
  margin: 0;
  padding-block: 0.75rem;
}
</style>
