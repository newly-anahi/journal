<script setup lang="ts">
import { Button, Icon, IconButton } from "@journal/ui-common";
import { ChevronLeft, ChevronRight } from "lucide-vue-next";
import { DateTime } from "luxon";
import { computed } from "vue";

import {
  buildMonthGrid,
  currentMonth,
  formatMonthTitle,
  shiftMonth,
  type CalendarDay,
} from "../calendarMonth";
import { moodLabel, MOODS, type MoodLevel } from "../mood";

// A month grid, weeks starting Monday. A dot marks a day in `entryDates`, an
// outline today, a filled cell `shownDate`, a tint a day in `moods`. On the
// filled cell the mood is a small bar. The parent owns the month.
const props = defineProps<{
  entryDates: Set<string>;
  shownDate: string;
  moods: Map<string, MoodLevel>;
}>();

const emit = defineEmits<{ select: [date: string] }>();

const month = defineModel<string>("month", { required: true });

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const grid = computed(() => buildMonthGrid(month.value));
const today = computed(() => DateTime.now().toISODate());
const isCurrentMonth = computed(() => month.value === currentMonth());

// The neighbouring months' days are faded, too faint for a tint behind them.
const monthHasMood = computed(() =>
  grid.value.flat().some((day) => day.inMonth && props.moods.has(day.date)),
);

function hasEntry(date: string) {
  return props.entryDates.has(date);
}

function moodClass(day: CalendarDay) {
  const level = day.inMonth ? props.moods.get(day.date) : undefined;
  return level === undefined ? undefined : `mood level-${level}`;
}

function dayLabel(date: string) {
  const level = props.moods.get(date);
  const entry = hasEntry(date) ? ", has an entry" : "";
  const mood = level === undefined ? "" : `, mood: ${moodLabel(level)}`;

  return `${date}${entry}${mood}`;
}
</script>

<template>
  <div class="calendar-month">
    <div class="month-header">
      <IconButton
        aria-label="Previous month"
        @click="month = shiftMonth(month, -1)"
      >
        <Icon :icon="ChevronLeft" :size="20" />
      </IconButton>
      <h2 class="month-title">{{ formatMonthTitle(month) }}</h2>
      <IconButton aria-label="Next month" @click="month = shiftMonth(month, 1)">
        <Icon :icon="ChevronRight" :size="20" />
      </IconButton>
      <Button :disabled="isCurrentMonth" @click="month = currentMonth()">
        Today
      </Button>
    </div>

    <div class="weekdays" aria-hidden="true">
      <span v-for="weekday in WEEKDAYS" :key="weekday">{{ weekday }}</span>
    </div>

    <div v-for="week in grid" :key="week[0]?.date" class="week">
      <button
        v-for="day in week"
        :key="day.date"
        type="button"
        class="day"
        :class="[
          moodClass(day),
          {
            muted: !day.inMonth,
            today: day.date === today,
            shown: day.date === shownDate,
          },
        ]"
        :aria-label="dayLabel(day.date)"
        @click="emit('select', day.date)"
      >
        <span>{{ day.dayOfMonth }}</span>
        <span class="dot" :class="{ visible: hasEntry(day.date) }" />
      </button>
    </div>

    <ul v-if="monthHasMood" class="legend" aria-label="Mood colours">
      <li v-for="mood in MOODS" :key="mood.level">
        <span class="swatch" :class="`level-${mood.level}`" />
        {{ mood.label }}
      </li>
    </ul>
  </div>
</template>

<style scoped lang="scss">
.calendar-month {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.month-header {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  margin-bottom: 0.5rem;
}
.month-title {
  flex: 1;
  margin: 0;
  font-family: var(--font-serif);
  font-size: 1.125rem;
  font-weight: 600;
  text-align: center;
}
.weekdays,
.week {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 0.125rem;
}
.weekdays {
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  text-align: center;
  color: var(--color-text-muted);
}
.day {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.125rem;
  min-height: 44px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: none;
  color: var(--color-text);
  font: inherit;
  font-family: var(--font-sans);
  font-size: 0.875rem;
  cursor: pointer;

  &.muted {
    color: var(--color-text-muted);
    opacity: 0.55;
  }

  &.today {
    border-color: var(--color-accent);
  }

  // The accent outline fades into the tints.
  &.today.mood:not(.shown) {
    border: 2px solid var(--color-text);
  }

  &.shown {
    background: var(--color-accent);
    color: var(--color-accent-ink);
    opacity: 1;
  }
}
@for $level from 1 through 5 {
  .day.level-#{$level}:not(.shown),
  .swatch.level-#{$level} {
    background: var(--color-mood-#{$level});
  }

  // The shown day keeps its accent fill.
  .day.shown.level-#{$level}::after {
    background: var(--color-mood-#{$level});
  }
}
.day.shown.mood::after {
  content: "";
  position: absolute;
  top: 3px;
  width: 16px;
  height: 4px;
  border: 1px solid var(--color-accent-ink);
  border-radius: 2px;
}
.legend {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.25rem 0.75rem;
  margin: 0.5rem 0 0;
  padding: 0;
  list-style: none;
  font-size: 0.75rem;
  color: var(--color-text-muted);

  li {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }
}
.swatch {
  width: 12px;
  height: 12px;
  border-radius: var(--radius-sm);
}
.dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  visibility: hidden;

  &.visible {
    visibility: visible;
  }
}
</style>
