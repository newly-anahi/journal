<script setup lang="ts">
import { Alert, Button, Icon, IconButton } from "@journal/ui-common";
import { CalendarPlus, Plus } from "lucide-vue-next";
import { computed, onMounted, ref } from "vue";

import type { Habit } from "../api";
import { blockTime } from "../blockTime";
import { useAction } from "../composables/useAction";
import { useHabits } from "../composables/useHabits";
import { isActiveOrDone } from "../dayHabits";
import { formatWeekday } from "../dates";
import { countDoneInWeek, weekAsked, weekOf } from "../habitWeek";
import HabitDialog from "./HabitDialog.vue";
import RetryButton from "./RetryButton.vue";

// Loads its own data and shows its own errors, apart from whatever it sits above.
// A tick marks `date`; the count and dots cover the week `date` falls in.
const props = defineProps<{ date: string }>();

const { habits, loaded, loadHabits, markHabitDone, unmarkHabitDone } =
  useHabits();
const { error, attempt, attemptOnce } = useAction();

// The open dialog: without a habit it adds one.
const dialog = ref<{ habit?: Habit } | null>(null);

onMounted(() => {
  if (!loaded.value) attempt(loadHabits);
});

const week = computed(() => weekOf(props.date));

const rows = computed(() => {
  const listed = habits.value.filter((h) => isActiveOrDone(h, props.date));

  return listed.map((habit) => {
    const count = countDoneInWeek(habit.done_dates, props.date);
    const done = habit.done_dates.includes(props.date);
    // That week's own number, today's for one not asked then.
    const asked = weekAsked(habit, props.date) ?? habit.times_per_week;

    return { habit, count, done, asked };
  });
});

function dotsLabel(habit: Habit): string {
  const doneDays = week.value.filter((day) => habit.done_dates.includes(day));
  const names = doneDays.map(formatWeekday).join(", ");

  return `Done this week: ${names === "" ? "no days" : names}`;
}

function toggle(habit: Habit, done: boolean, event: Event) {
  // The box follows the saved state: a failed or ignored tap leaves no false tick.
  (event.target as HTMLInputElement).checked = done;

  const write = done ? unmarkHabitDone : markHabitDone;
  const date = props.date;

  return attemptOnce(habit.id, () => write(habit.id, date));
}

function block(habit: Habit) {
  return attempt(() => blockTime(habit.text));
}
</script>

<template>
  <section class="habits">
    <h2 class="section-label">Habits</h2>
    <Alert v-if="error !== null">{{ error }}</Alert>
    <RetryButton
      v-if="!loaded && error !== null"
      @click="attempt(loadHabits)"
    />
    <p v-else-if="!loaded" class="note">Loading…</p>
    <template v-else>
      <div v-for="row in rows" :key="row.habit.id" class="habit">
        <label class="habit-check">
          <input
            type="checkbox"
            class="habit-checkbox"
            :checked="row.done"
            :aria-label="row.habit.text"
            @change="toggle(row.habit, row.done, $event)"
          />
        </label>
        <button
          type="button"
          class="habit-name"
          @click="dialog = { habit: row.habit }"
        >
          {{ row.habit.text }}
          <span v-if="row.habit.minimum !== null" class="habit-minimum">
            {{ row.habit.minimum }}
          </span>
        </button>
        <span class="habit-count" :class="{ reached: row.count >= row.asked }">
          {{ row.count }} of {{ row.asked }}
          <span class="visually-hidden">this week</span>
        </span>
        <IconButton
          :aria-label="`Block time for ${row.habit.text}`"
          :title="`Block time for ${row.habit.text}`"
          @click="block(row.habit)"
        >
          <Icon :icon="CalendarPlus" :size="15" />
        </IconButton>
        <div class="dots" role="img" :aria-label="dotsLabel(row.habit)">
          <span
            v-for="day in week"
            :key="day"
            class="dot"
            :class="{
              filled: row.habit.done_dates.includes(day),
              shown: day === date,
            }"
          />
        </div>
      </div>

      <Button class="add-habit" @click="dialog = {}">
        <Icon :icon="Plus" :size="14" />
        Add habit
      </Button>
    </template>

    <HabitDialog v-if="dialog" :habit="dialog.habit" @close="dialog = null" />
  </section>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

.habits {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--color-border-soft);
  font-family: var(--font-sans);
}
.section-label {
  margin: 0;
  font-size: 0.7rem;
  font-weight: 400;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--color-text-muted);
}
.note {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
// The dots sit in a second row, under the name.
.habit {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  column-gap: 0.5rem;
}
// The label is the touch target; the checkbox itself stays small.
.habit-check {
  display: flex;
  align-items: center;
  justify-content: center;

  @include r.phone {
    width: r.$touch-target;
    height: r.$touch-target;
  }
}
.habit-checkbox {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--color-accent);

  @include r.phone {
    width: 22px;
    height: 22px;
  }
}
.habit-name {
  padding: 0.25rem 0;
  border: none;
  background: none;
  font: inherit;
  color: var(--color-text);
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;

  @include r.phone {
    min-height: r.$touch-target;
  }
}
.habit-minimum {
  display: block;
  font-size: 0.8125rem;
  color: var(--color-text-muted);
}
.habit-count {
  font-size: 0.8125rem;
  color: var(--color-text-muted);
  white-space: nowrap;

  &.reached {
    color: var(--color-accent-strong);
    font-weight: 600;
  }
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.dots {
  grid-column: 2 / -1;
  display: flex;
  gap: 0.375rem;
  padding: 2px 0;
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1px solid var(--color-border);

  &.filled {
    background: var(--color-accent);
    border-color: var(--color-accent);
  }

  &.shown {
    outline: 1px solid var(--color-text);
    outline-offset: 1px;
  }
}
.add-habit {
  align-self: flex-start;
}
</style>
