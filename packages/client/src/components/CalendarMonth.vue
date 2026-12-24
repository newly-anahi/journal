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
} from "../calendarMonth";
import { MOODS, type MoodLevel } from "../mood";
import DayCell from "./DayCell.vue";

// A month grid, weeks starting Monday. A dot marks a day in `entryDates`, an
// outline today, a filled cell `shownDate`, a tint a day in `moods`. The parent
// owns the month.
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
      <DayCell
        v-for="day in week"
        :key="day.date"
        :date="day.date"
        :written="entryDates.has(day.date)"
        :today="day.date === today"
        :shown="day.date === shownDate"
        :muted="!day.inMonth"
        :mood="moods.get(day.date)"
        @click="emit('select', day.date)"
      />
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
@for $level from 1 through 5 {
  .swatch.level-#{$level} {
    background: var(--color-mood-#{$level});
  }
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
</style>
