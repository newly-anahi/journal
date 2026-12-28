<script setup lang="ts">
import { computed } from "vue";

import type { JournalEvent, Task } from "../api";
import { eventTitle } from "../calendarEvents";
import { boxText } from "../calendarGesture";
import {
  DAY_MINUTES,
  dayItems,
  eventColor,
  hourAt,
  isItemDone,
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
import CalendarBoxText from "./CalendarBoxText.vue";

// Where a screen reader's tap starts on a day to come.
const UNPLACED_HOUR = 9;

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
  /** Minutes on the clock, for the line at now. */
  nowMinutes: number;
}>();

const emit = defineEmits<{
  event: [event: CalendarEvent];
  /** The thin all-day line was tapped. */
  openAllDay: [];
  journalEvent: [journalEvent: JournalEvent, on: string];
  todo: [task: Task];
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

// The timed things, each with how its box holds its text.
const boxes = computed(() =>
  day.value.timed.map((item) => {
    const height = ((item.bottom - item.top) / 60) * props.hourHeight;
    return { item, text: boxText(height) };
  }),
);

// What a screen reader says of an event, todo or habit of the journal's.
const ownLabel = (item: Source): string => {
  let kind = item.kind === "todo" ? "todo" : "event";
  if (item.kind === "journal" && item.habit !== null) kind = "habit";
  const done = isItemDone(item) ? ", done" : "";

  return `${timesOf(item)} ${itemTitle(item)}, ${kind}${done}`.trim();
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
  <div class="calendar-column" :class="{ today: isToday }">
    <div class="head">
      <RouterLink
        :to="{
          name: 'phone-day',
          params: { date },
          query: { from: 'calendar' },
        }"
        class="name"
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
          <button
            v-else
            type="button"
            class="item own"
            :class="{ done: isItemDone(item) }"
            :aria-label="ownLabel(item)"
            @click="open(item)"
          >
            {{ itemTitle(item) }}
          </button>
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
      <template
        v-for="{ item, text } in boxes"
        :key="`${keyOf(item)}-${item.start}`"
      >
        <RouterLink
          v-if="item.kind === 'notification'"
          :to="{
            name: 'phone-notification',
            params: { id: item.notification.id },
          }"
          class="item timed notification"
          :class="{ tight: !text.isPadded }"
          :style="placeOf(item)"
          :aria-label="`${timesOf(item)} ${itemTitle(item)}, notification`"
        >
          <CalendarBoxText
            :title="itemTitle(item)"
            :times="timesOf(item)"
            :lines="text.lines"
            :line-height="text.lineHeight"
          />
        </RouterLink>
        <button
          v-else-if="item.kind === 'event'"
          type="button"
          class="item timed event"
          :class="{ tight: !text.isPadded }"
          :style="placeOf(item)"
          :aria-label="`${timesOf(item)} ${itemTitle(item)}`"
          @click="emit('event', item.event)"
        >
          <CalendarBoxText
            :title="itemTitle(item)"
            :times="timesOf(item)"
            :lines="text.lines"
            :line-height="text.lineHeight"
          />
        </button>
        <button
          v-else
          type="button"
          class="item timed own"
          :class="{ done: isItemDone(item), tight: !text.isPadded }"
          :style="placeOf(item)"
          :aria-label="ownLabel(item)"
          @click="open(item)"
        >
          <CalendarBoxText
            :title="itemTitle(item)"
            :times="timesOf(item)"
            :lines="text.lines"
            :line-height="text.lineHeight"
          />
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
  border-radius: var(--radius-sm);
  color: var(--color-accent-strong);
  font-size: 0.875rem;
  text-align: center;
  text-decoration: none;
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

// The journal's own events, todos and habits.
.own {
  border: 1px dashed var(--color-accent-ink);
  background: var(--color-accent);
  color: var(--color-accent-ink);

  &.done {
    opacity: 0.55;
    text-decoration: line-through;
  }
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
// A button else centres what it holds.
.timed {
  position: absolute;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  // Thin, so a short box has room for its line.
  padding-block: 1px;

  &.tight {
    padding-block: 0;
  }
}
// Today's: a faint rose, opaque so the hours pass under its head.
.today {
  --tint: color-mix(in srgb, var(--color-accent) 10%, var(--color-bg));

  .head,
  .hours-of-day {
    background-color: var(--tint);
  }
  // Filled, as a picked choice is.
  .name {
    background: var(--color-accent);
    color: var(--color-accent-ink);
    font-weight: 600;
  }
}
.now {
  position: absolute;
  left: 0;
  right: 0;
  z-index: 1;
  border-top: 2px solid var(--color-danger);
  pointer-events: none;

  // A clock hand's end, within a box's edge and padding.
  &::before {
    content: "";
    position: absolute;
    top: -5px;
    left: -3px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--color-danger);
  }
}
</style>
