<script setup lang="ts">
import { computed } from "vue";

import type { JournalEvent } from "../api";
import { eventTitle } from "../calendarEvents";
import {
  DAY_MINUTES,
  dayItems,
  eventColor,
  hourAt,
  type TimedEvent,
  type TimedItem,
  timedTitle,
} from "../dayColumn";
import {
  clockTimeAt,
  clockTimeOf,
  formatDayOfMonth,
  formatFullDay,
  formatTimeRange,
} from "../dates";
import type { JournalNotification } from "../notifications";
import { endAfter } from "../notificationEnd";
import type { CalendarEvent } from "../shell";

// Where a screen reader's tap starts on a day to come.
const UNPLACED_HOUR = 9;

// One day of the calendar: its name and all-day strip, then its hours.
const props = defineProps<{
  date: string;
  today: string;
  events: CalendarEvent[];
  notifications: JournalNotification[];
  journalEvents: JournalEvent[];
  /** The all-day strip is lines of titles, else a thin line. */
  allDayOpen: boolean;
  /** The fewest minutes a box is drawn over. */
  shortest: number;
  /** Minutes on the clock, for the line at now. */
  nowMinutes: number;
}>();

const emit = defineEmits<{
  event: [event: CalendarEvent];
  /** The thin all-day line was tapped. */
  openAllDay: [];
  journalEvent: [journalEvent: TimedEvent];
  /** An empty hour. */
  hour: [date: string, time: string];
}>();

const day = computed(() =>
  dayItems(
    props.date,
    props.events,
    props.notifications,
    props.journalEvents,
    props.today,
    "system",
    props.shortest,
  ),
);
// The thin line takes the first one's color.
const stripe = computed(() => eventColor(day.value.allDay[0]?.color ?? null));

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

// The thing's own times, which may reach past this day.
const timesOf = (item: TimedItem): string => {
  if (item.kind !== "event") {
    const blocked =
      item.kind === "journal" ? item.journalEvent : item.notification;
    const { time, minutes } = blocked;
    return formatTimeRange(time, endAfter(time, minutes));
  }
  if (item.event.allDay) return "";

  const start = clockTimeOf(item.event.start);
  return formatTimeRange(start, clockTimeOf(item.event.end));
};

const keyOf = (item: TimedItem): string => {
  switch (item.kind) {
    case "event":
      return `${item.kind}-${item.event.id}-${item.event.start}`;
    case "notification":
      return `${item.kind}-${item.notification.id}-${item.start}`;
    case "journal":
      return `${item.kind}-${item.journalEvent.id}-${item.start}`;
  }
};

// Screen readers and keyboards click with no point: today's next hour.
const unplacedHour = () => {
  if (!isToday.value) return UNPLACED_HOUR;

  return Math.min(23, Math.floor(props.nowMinutes / 60) + 1);
};

function tapHour(e: MouseEvent) {
  const isPlaced = e.detail > 0;
  const hours = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const hour = isPlaced
    ? hourAt(e.clientY - hours.top, hours.height)
    : unplacedHour();

  emit("hour", props.date, clockTimeAt(hour * 60));
}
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
      <div v-if="allDayOpen" class="all-day">
        <button
          v-for="event in day.allDay"
          :key="`${event.id}-${event.start}`"
          type="button"
          class="item event"
          :style="{ '--stripe': eventColor(event.color) }"
          @click="emit('event', event)"
        >
          {{ eventTitle(event) }}
        </button>
      </div>
      <button
        v-else-if="day.allDay.length > 0"
        type="button"
        class="thin"
        :style="{ '--stripe': stripe }"
        :aria-label="`${day.allDay.length} all day, ${fullName}. Show`"
        @click="emit('openAllDay')"
      />
      <div v-else class="all-day" />
    </div>
    <div class="hours-of-day">
      <!-- Under all that's drawn, so a tap on one never reaches it. -->
      <button
        v-if="date >= today"
        type="button"
        class="empty"
        :aria-label="`Block time, ${fullName}`"
        @click="tapHour"
      />
      <template v-for="item in day.timed" :key="keyOf(item)">
        <RouterLink
          v-if="item.kind === 'notification'"
          :to="{
            name: 'phone-notification',
            params: { id: item.notification.id },
          }"
          class="item timed notification"
          :style="placeOf(item)"
          :aria-label="`${timesOf(item)} ${timedTitle(item)}, blocked`"
        >
          <span>{{ timedTitle(item) }}</span>
          <span>{{ timesOf(item) }}</span>
        </RouterLink>
        <button
          v-else-if="item.kind === 'journal'"
          type="button"
          class="item timed block"
          :style="placeOf(item)"
          :aria-label="`${timesOf(item)} ${timedTitle(item)}, blocked`"
          @click="emit('journalEvent', item.journalEvent)"
        >
          <span>{{ timedTitle(item) }}</span>
          <span>{{ timesOf(item) }}</span>
        </button>
        <button
          v-else
          type="button"
          class="item timed event"
          :style="placeOf(item)"
          :aria-label="`${timesOf(item)} ${timedTitle(item)}`"
          @click="emit('event', item.event)"
        >
          <span>{{ timedTitle(item) }}</span>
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
  height: var(--strip);
  overflow-y: auto;
  overscroll-behavior: contain;
}
.thin {
  @include p.bare;
  display: block;
  width: 100%;
  height: var(--strip);
  padding: 0 0.125rem;

  &::after {
    content: "";
    display: block;
    height: 0.25rem;
    border-radius: var(--radius-sm);
    background: var(--stripe, var(--color-text-muted));
  }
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
// The journal's own: time blocked once, and a notification's every week.
.block {
  border: 1px dashed var(--color-accent-ink);
  background: var(--color-accent);
  color: var(--color-accent-ink);
}
.notification {
  border: 1px dashed var(--color-flower);
  background: color-mix(
    in srgb,
    var(--color-flower) 35%,
    var(--color-surface-raised)
  );
  color: var(--color-text);
}
.all-day .item {
  flex: none;
  height: var(--line);
  white-space: nowrap;
  text-overflow: ellipsis;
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
.empty {
  @include p.bare;
  position: absolute;
  inset: 0;
  width: 100%;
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
