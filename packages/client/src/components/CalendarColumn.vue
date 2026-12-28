<script setup lang="ts">
import { computed } from "vue";

import type { JournalEvent, Task } from "../api";
import { eventTitle } from "../calendarEvents";
import {
  DAY_MINUTES,
  dayItems,
  eventColor,
  hourAt,
  itemTitle,
  type Journal,
  type Source,
  type TimedItem,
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
import CalendarOwnItem from "./CalendarOwnItem.vue";

// Where a screen reader's tap starts on a day to come.
const UNPLACED_HOUR = 9;
// A box this tall has room for a tick.
const TICK_PX = 44;

// One day of the calendar: its name and all-day strip, then its hours.
const props = defineProps<{
  date: string;
  today: string;
  events: CalendarEvent[];
  notifications: JournalNotification[];
  journal: Journal;
  /** The height of an hour, in pixels. */
  hourHeight: number;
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
  journalEvent: [journalEvent: JournalEvent, on: string];
  todo: [task: Task];
  /** A tick on a todo's or a habit's box. */
  tick: [item: Source, done: boolean];
  /** An empty hour. */
  hour: [date: string, time: string];
  /** The empty part of the opened all-day strip. */
  allDayTap: [date: string];
}>();

const day = computed(() =>
  dayItems(
    props.date,
    props.events,
    props.notifications,
    props.journal,
    props.today,
    "system",
    props.shortest,
  ),
);
// The thin line takes the first one's color.
const stripe = computed(() => {
  const first = day.value.allDay.at(0);
  if (first === undefined) return undefined;

  return first.kind === "event"
    ? eventColor(first.event.color)
    : "var(--color-accent)";
});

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

// The thing's own start and length, null for all day.
const spanOf = (item: Source) => {
  switch (item.kind) {
    case "notification":
      return item.notification;
    case "journal":
      return item.journalEvent;
    case "todo":
      return item.task.timing;
    case "event":
      return null;
  }
};

// The thing's own times, which may reach past this day.
const timesOf = (item: Source): string => {
  if (item.kind === "event") {
    if (item.event.allDay) return "";

    const start = clockTimeOf(item.event.start);
    return formatTimeRange(start, clockTimeOf(item.event.end));
  }
  const span = spanOf(item);
  if (!span || span.time === null) return "";

  return formatTimeRange(span.time, endAfter(span.time, span.minutes));
};

// Todos, and a running habit's on a day not to come.
const canTick = (item: Source): boolean => {
  if (item.kind === "todo") return true;

  return (
    item.kind === "journal" &&
    item.habit !== null &&
    item.habit.active &&
    item.on <= props.today
  );
};

const isTall = (item: TimedItem): boolean => {
  const height = ((item.bottom - item.top) / 60) * props.hourHeight;

  // Rounded, as the shortest box is worked out from the same height.
  return Math.round(height) >= TICK_PX;
};

function open(item: Source) {
  if (item.kind === "todo") emit("todo", item.task);
  else if (item.kind === "journal") {
    emit("journalEvent", item.journalEvent, item.on);
  }
}

const keyOf = (item: Source): string => {
  switch (item.kind) {
    case "event":
      return `${item.kind}-${item.event.id}-${item.event.start}`;
    case "notification":
      return `${item.kind}-${item.notification.id}`;
    case "journal":
      return `${item.kind}-${item.journalEvent.id}-${item.on}`;
    case "todo":
      return `${item.kind}-${item.task.id}`;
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
        <template v-for="item in day.allDay" :key="keyOf(item)">
          <button
            v-if="item.kind === 'event'"
            type="button"
            class="item event"
            :style="{ '--stripe': eventColor(item.event.color) }"
            @click="emit('event', item.event)"
          >
            {{ eventTitle(item.event) }}
          </button>
          <CalendarOwnItem
            v-else
            :item="item"
            times=""
            :tickable="canTick(item)"
            @open="open(item)"
            @tick="emit('tick', item, $event)"
          />
        </template>
        <button
          v-if="date >= today"
          type="button"
          class="empty-strip"
          :aria-label="`New all-day event, ${fullName}`"
          @click="emit('allDayTap', date)"
        />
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
        :aria-label="`New event, ${fullName}`"
        @click="tapHour"
      />
      <template v-for="item in day.timed" :key="`${keyOf(item)}-${item.start}`">
        <RouterLink
          v-if="item.kind === 'notification'"
          :to="{
            name: 'phone-notification',
            params: { id: item.notification.id },
          }"
          class="item timed notification"
          :style="placeOf(item)"
          :aria-label="`${timesOf(item)} ${itemTitle(item)}, notification`"
        >
          <span>{{ itemTitle(item) }}</span>
          <span>{{ timesOf(item) }}</span>
        </RouterLink>
        <button
          v-else-if="item.kind === 'event'"
          type="button"
          class="item timed event"
          :style="placeOf(item)"
          :aria-label="`${timesOf(item)} ${itemTitle(item)}`"
          @click="emit('event', item.event)"
        >
          <span>{{ itemTitle(item) }}</span>
          <span>{{ timesOf(item) }}</span>
        </button>
        <CalendarOwnItem
          v-else
          class="placed"
          :style="placeOf(item)"
          :item="item"
          :times="timesOf(item)"
          :tickable="canTick(item) && isTall(item)"
          @open="open(item)"
          @tick="emit('tick', item, $event)"
        />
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

.notification {
  border: 1px dashed var(--color-flower);
  background: color-mix(
    in srgb,
    var(--color-flower) 35%,
    var(--color-surface-raised)
  );
  color: var(--color-text);
}
.all-day .item,
.all-day .calendar-own-item {
  flex: none;
  height: var(--line);
  white-space: nowrap;
  text-overflow: ellipsis;
}
// Always a line's worth to tap, past what the strip holds.
.empty-strip {
  @include p.bare;
  flex: 1 0 var(--line);
  width: 100%;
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
.placed {
  position: absolute;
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
