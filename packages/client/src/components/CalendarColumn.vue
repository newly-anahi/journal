<script setup lang="ts">
import { computed } from "vue";

import { eventTitle } from "../calendarEvents";
import {
  DAY_MINUTES,
  dayItems,
  eventColor,
  type TimedItem,
} from "../dayColumn";
import {
  formatClockTime,
  formatDayOfMonth,
  formatFullDay,
  formatTimeRange,
} from "../dates";
import type { JournalNotification } from "../notifications";
import { endAfter } from "../notificationEnd";
import type { CalendarEvent } from "../shell";

// One day of the calendar: its name and all-day strip, then its hours.
const props = defineProps<{
  date: string;
  today: string;
  events: CalendarEvent[];
  notifications: JournalNotification[];
  /** Minutes on the clock, for the line at now. */
  nowMinutes: number;
}>();

const emit = defineEmits<{
  event: [event: CalendarEvent];
  allDay: [date: string, events: CalendarEvent[]];
}>();

const day = computed(() =>
  dayItems(props.date, props.events, props.notifications, props.today),
);
// Three or more: one, and how many more.
const inStrip = computed(() => {
  const { allDay } = day.value;
  return allDay.length > 2 ? allDay.slice(0, 1) : allDay;
});
const more = computed(() => day.value.allDay.length - inStrip.value.length);

// The month is in the header: the full date is for a screen reader.
const name = computed(() => formatDayOfMonth(props.date));
const fullName = computed(() => formatFullDay(props.date));
const isToday = computed(() => props.date === props.today);

const percent = (minutes: number): string => {
  return `${(minutes / DAY_MINUTES) * 100}%`;
};

const placeOf = (item: TimedItem) => {
  const { top, bottom, lane, lanes } = item;
  const color = item.kind === "event" ? eventColor(item.event.color) : null;

  return {
    top: percent(top),
    height: percent(bottom - top),
    left: `${(lane / lanes) * 100}%`,
    width: `${100 / lanes}%`,
    "--stripe": color ?? undefined,
  };
};

const titleOf = (item: TimedItem): string => {
  if (item.kind === "block") return item.notification.name;

  return eventTitle(item.event);
};

// The thing's own times, which may reach past this day.
const timesOf = (item: TimedItem): string => {
  if (item.kind === "block") {
    const { time, minutes } = item.notification;
    return formatTimeRange(time, endAfter(time, minutes));
  }
  if (item.event.allDay) return "";

  const start = formatClockTime(item.event.start);
  return formatTimeRange(start, formatClockTime(item.event.end));
};

const keyOf = (item: TimedItem): string => {
  if (item.kind === "block") {
    return `${item.notification.id}-${item.start}`;
  }

  return `${item.event.id}-${item.event.start}`;
};
</script>

<template>
  <div class="calendar-column">
    <div class="head">
      <RouterLink
        :to="{
          name: 'phone-day',
          params: { date },
          query: { from: 'calendar' },
        }"
        class="name"
        :class="{ today: isToday }"
        :aria-current="isToday ? 'date' : undefined"
        :aria-label="fullName"
      >
        {{ name }}
      </RouterLink>
      <div class="all-day">
        <button
          v-for="event in inStrip"
          :key="`${event.id}-${event.start}`"
          type="button"
          class="item event"
          :style="{ '--stripe': eventColor(event.color) }"
          @click="emit('event', event)"
        >
          {{ eventTitle(event) }}
        </button>
        <button
          v-if="more > 0"
          type="button"
          class="more"
          :aria-label="`${more} more all day, ${fullName}`"
          @click="emit('allDay', date, day.allDay)"
        >
          +{{ more }}
        </button>
      </div>
    </div>
    <div class="hours-of-day">
      <template v-for="item in day.timed" :key="keyOf(item)">
        <RouterLink
          v-if="item.kind === 'block'"
          :to="{
            name: 'phone-notification',
            params: { id: item.notification.id },
          }"
          class="item timed block"
          :style="placeOf(item)"
          :aria-label="`${timesOf(item)} ${titleOf(item)}, blocked`"
        >
          <span>{{ titleOf(item) }}</span>
          <span>{{ timesOf(item) }}</span>
        </RouterLink>
        <button
          v-else
          type="button"
          class="item timed event"
          :style="placeOf(item)"
          :aria-label="`${timesOf(item)} ${titleOf(item)}`"
          @click="emit('event', item.event)"
        >
          <span>{{ titleOf(item) }}</span>
          <span>{{ timesOf(item) }}</span>
        </button>
      </template>
      <div
        v-if="isToday"
        class="now"
        :style="{ top: percent(nowMinutes) }"
        aria-hidden="true"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.head {
  position: sticky;
  top: 0;
  z-index: 2;
  height: var(--head);
  background: var(--color-bg);
  border-bottom: 1px solid var(--color-border);
  border-left: 1px solid var(--color-border-soft);
  box-sizing: border-box;
}
.name {
  display: flex;
  align-items: center;
  justify-content: center;
  height: var(--name);
  box-sizing: border-box;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  color: var(--color-accent-strong);
  font-size: 0.875rem;
  text-align: center;
  text-decoration: none;

  // Outlined, as the month grid marks it.
  &.today {
    border-color: var(--color-accent);
    font-weight: 600;
  }
}
.all-day {
  display: flex;
  flex-direction: column;
}
.item {
  display: block;
  box-sizing: border-box;
  overflow: hidden;
  padding: 0.125rem 0.25rem;
  border-radius: var(--radius-sm);
  font: inherit;
  font-size: 0.75rem;
  line-height: 1.25;
  text-align: left;
  text-decoration: none;
  overflow-wrap: anywhere;
  cursor: pointer;
}
// Someone else's: plain, with a stripe of its calendar's color.
.event {
  border: 1px solid var(--color-border-soft);
  border-left: 4px solid var(--stripe, var(--color-border));
  background: var(--color-surface-raised);
  color: var(--color-text);
}
// The journal's own.
.block {
  border: 1px dashed var(--color-accent-ink);
  background: var(--color-accent);
  color: var(--color-accent-ink);
}
.all-day .item {
  height: var(--line);
  white-space: nowrap;
  text-overflow: ellipsis;
}
.more {
  @include p.link;
  height: var(--line);
  justify-content: center;
}
.hours-of-day {
  position: relative;
  height: calc(24 * var(--hour));
  border-left: 1px solid var(--color-border-soft);
  background: repeating-linear-gradient(
    to bottom,
    var(--color-border-soft) 0 1px,
    transparent 1px var(--hour)
  );
}
// A button else centres what it holds.
.timed {
  position: absolute;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
}
.now {
  position: absolute;
  left: 0;
  right: 0;
  z-index: 1;
  border-top: 2px solid var(--color-danger);
  pointer-events: none;
}
</style>
