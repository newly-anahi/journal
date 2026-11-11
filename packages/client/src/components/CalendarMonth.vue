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

// A month grid, weeks starting Monday. A dot marks a day in `entryDates`, an
// outline today, a filled cell `shownDate`. The parent owns the month.
const props = defineProps<{
  entryDates: Set<string>;
  shownDate: string;
}>();

const emit = defineEmits<{ select: [date: string] }>();

const month = defineModel<string>("month", { required: true });

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const grid = computed(() => buildMonthGrid(month.value));
const today = computed(() => DateTime.now().toISODate());
const isCurrentMonth = computed(() => month.value === currentMonth());

function hasEntry(date: string) {
  return props.entryDates.has(date);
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
        :class="{
          muted: !day.inMonth,
          today: day.date === today,
          shown: day.date === shownDate,
        }"
        :aria-label="day.date + (hasEntry(day.date) ? ', has an entry' : '')"
        @click="emit('select', day.date)"
      >
        <span>{{ day.dayOfMonth }}</span>
        <span class="dot" :class="{ visible: hasEntry(day.date) }" />
      </button>
    </div>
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

  &.shown {
    background: var(--color-accent);
    color: var(--color-accent-ink);
    opacity: 1;
  }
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
