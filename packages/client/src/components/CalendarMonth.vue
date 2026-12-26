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
import { formatIsoWeekday, WEEKDAYS_SHOWN } from "../dates";
import DayCell from "./DayCell.vue";

// A month grid, weeks starting Sunday. A petal marks a day in `entryDates`, a
// rose one in `favoriteDates`, an outline today. A day after today can't be
// tapped, nor a later month opened. The parent owns the month.
defineProps<{ entryDates: Set<string>; favoriteDates: Set<string> }>();

const emit = defineEmits<{ select: [date: string]; hold: [date: string] }>();

const month = defineModel<string>("month", { required: true });

const WEEKDAYS = WEEKDAYS_SHOWN.map(formatIsoWeekday);

const grid = computed(() => buildMonthGrid(month.value));
const today = computed(() => DateTime.now().toISODate());
const isCurrentMonth = computed(() => month.value === currentMonth());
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
      <IconButton
        aria-label="Next month"
        :disabled="month >= currentMonth()"
        @click="month = shiftMonth(month, 1)"
      >
        <Icon :icon="ChevronRight" :size="20" />
      </IconButton>
      <Button :disabled="isCurrentMonth" @click="month = currentMonth()">
        This month
      </Button>
    </div>

    <div class="weekdays" aria-hidden="true">
      <span v-for="weekday in WEEKDAYS" :key="weekday">{{ weekday }}</span>
    </div>

    <div
      v-for="week in grid"
      :key="week[0]?.date"
      class="week"
      @contextmenu.prevent
    >
      <DayCell
        v-for="day in week"
        :key="day.date"
        :date="day.date"
        :written="entryDates.has(day.date)"
        :favorite="favoriteDates.has(day.date)"
        :today="day.date === today"
        :muted="!day.inMonth"
        :disabled="day.date > today"
        @press="emit('select', day.date)"
        @hold="day.date <= today && emit('hold', day.date)"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.calendar-month {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  // A held day must not select text or open Android's menu.
  user-select: none;
  -webkit-touch-callout: none;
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
</style>
