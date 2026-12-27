<script setup lang="ts">
import {
  Alert,
  Button,
  ListRow,
  PickDialog,
  Section,
} from "@journal/ui-common";
import { DateTime } from "luxon";
import { computed, onMounted, ref, useTemplateRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import type { Block } from "../api";
import BlockDialog from "../components/BlockDialog.vue";
import { eventTitle, missingCalendars } from "../calendarEvents";
import CalendarColumn from "../components/CalendarColumn.vue";
import CalendarEventDialog from "../components/CalendarEventDialog.vue";
import CalendarViewSwitch from "../components/CalendarViewSwitch.vue";
import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import { useAction } from "../composables/useAction";
import { useBlockedTime } from "../composables/useBlockedTime";
import { useCalendarEvents } from "../composables/useCalendarEvents";
import { useCalendarView } from "../composables/useCalendarView";
import { useNow } from "../composables/useNow";
import { useToday } from "../composables/useToday";
import { formatHeaderDay } from "../dates";
import {
  calendarDates,
  calendarRange,
  DAY_MINUTES,
  DAYS_EACH_WAY,
  dayFromQuery,
} from "../dayColumn";
import {
  type CalendarEvent,
  calendarEventsAvailable,
  openAppSettings,
} from "../shell";

// The phone's events and the journal's blocked time, a column a day.

// Columns with content on each side of those shown.
const BUFFER_DAYS = 7;
const OTHER_DAY_MINUTES = 7 * 60;
const BEFORE_NOW_MINUTES = 60;
// The grid scrolled this lately was still moving.
const STILL_MS = 100;
const HOURS = Array.from(
  { length: 24 },
  (_, hour) => `${String(hour).padStart(2, "0")}:00`,
);

const route = useRoute();
const router = useRouter();
const today = useToday();
const dates = computed(() => calendarDates(today.value));

// ============= The phone's events =============

// Null in a browser, and in an app too old to read them.
const calendar = calendarEventsAvailable
  ? useCalendarEvents(() => calendarRange(today.value))
  : null;
const events = computed(() => calendar?.events.value ?? []);
const permission = computed(() => calendar?.permission.value ?? null);
const eventsError = computed(() => calendar?.error.value ?? null);
const { error: actionError, attempt } = useAction();

const isUnasked = computed(
  () =>
    permission.value === "prompt" ||
    permission.value === "prompt-with-rationale",
);

const missing = computed(() => {
  if (!calendar?.loaded.value) return [];

  return missingCalendars(calendar.calendars.value);
});

// ============= Blocked time =============

const {
  notifications,
  blocks,
  settled: blockedSettled,
  notificationsError,
  blocksError,
  retryNotifications,
  retryBlocks,
} = useBlockedTime();

const isPending = computed(
  () => (calendar !== null && !calendar.settled.value) || !blockedSettled.value,
);
const hasProblems = computed(
  () =>
    calendar === null ||
    permission.value === "denied" ||
    isUnasked.value ||
    missing.value.length > 0 ||
    eventsError.value !== null ||
    notificationsError.value !== null ||
    blocksError.value !== null ||
    actionError.value !== null,
);

// ============= The columns =============

const { view, retaps } = useCalendarView();
// Opened while Month was the view used last: 3 days.
if (view.value === "month") view.value = "3";
const days = computed(() => (view.value === "1" ? "1" : "3"));
const shown = computed(() => Number(days.value));

const openedOn = dayFromQuery(route.query.day, today.value);
// The left column's place among the dates.
const left = ref(dates.value.indexOf(openedOn));

const isNear = (index: number): boolean => {
  const last = left.value + shown.value - 1;

  return index >= left.value - BUFFER_DAYS && index <= last + BUFFER_DAYS;
};
const isTodayShown = computed(
  () => left.value <= DAYS_EACH_WAY && DAYS_EACH_WAY < left.value + shown.value,
);

const screen = useTemplateRef("screen");
// Held back until the first place is set, so a kept one goes on top.
const ready = ref(false);

const columnWidth = (): number => {
  const column = screen.value?.scroller?.querySelector(".calendar-column");

  return column?.getBoundingClientRect().width ?? 0;
};

const scrollToColumn = (index: number) => {
  left.value = index;
  const scroller = screen.value?.scroller;
  if (scroller) scroller.scrollLeft = index * columnWidth();
};

const scrollToMinutes = (minutes: number) => {
  const scroller = screen.value?.scroller;
  const hoursOfDay = scroller?.querySelector(".hours");
  if (!scroller || !hoursOfDay) return;

  const height = hoursOfDay.getBoundingClientRect().height;
  scroller.scrollTop = (Math.max(0, minutes) / DAY_MINUTES) * height;
};

// ============= Now =============

const now = useNow();
const nowMinutes = computed(() => now.value.minutes);

const goToToday = () => {
  scrollToColumn(DAYS_EACH_WAY);
  scrollToMinutes(nowMinutes.value - BEFORE_NOW_MINUTES);
};

onMounted(() => {
  scrollToColumn(left.value);
  const isToday = openedOn === today.value;
  scrollToMinutes(
    isToday ? nowMinutes.value - BEFORE_NOW_MINUTES : OTHER_DAY_MINUTES,
  );
  ready.value = true;
});

// The Calendar tab, tapped again.
watch(retaps, goToToday);

// Another width of column: the same day stays on the left.
watch(shown, () => scrollToColumn(left.value), { flush: "post" });

// A new date moves every column, and the reach of what's read.
watch(
  today,
  (now, before) => {
    const moved = DateTime.fromISO(now).diff(DateTime.fromISO(before), "days");
    // Today on the left stays there: its place among the dates never moves.
    const shift = left.value === DAYS_EACH_WAY ? 0 : Math.round(moved.days);
    scrollToColumn(Math.max(0, left.value - shift));
    calendar?.load();
  },
  { flush: "post" },
);

let scrolledAt = 0;
// A tap that caught the grid moving.
let caughtMoving = false;

function onPointerDown() {
  caughtMoving = performance.now() - scrolledAt < STILL_MS;
}

function onScroll() {
  scrolledAt = performance.now();
  const scroller = screen.value?.scroller;
  const width = columnWidth();
  if (!scroller || width === 0) return;

  left.value = Math.round(scroller.scrollLeft / width);
}

// The swipe settled: the address names the left column. Today goes unnamed, so
// it follows a new date with no navigation to cut off the one going to Today.
function onScrollEnd() {
  const day = dates.value.at(left.value);
  if (route.name !== "phone-calendar") return;
  if (dayFromQuery(route.query.day, today.value) === day) return;

  // What opened the columns is kept: Back and the day it names need it.
  const { from } = route.query;
  const query = day === today.value ? { from } : { day, from };
  router.replace({ name: "phone-calendar", query });
}

// ============= Dialogs =============

const openEvent = ref<CalendarEvent | null>(null);
const allDayList = ref<{ date: string; events: CalendarEvent[] } | null>(null);

const allDayOptions = computed(() => {
  return (allDayList.value?.events ?? []).map((event) => ({
    id: `${event.id}-${event.start}`,
    label: eventTitle(event),
  }));
});

// The form's block, or where a new one starts.
type Form = { block?: Block; date: string; time: string };
const form = ref<Form | null>(null);

function openBlock(block: Block) {
  form.value = { block, date: block.block_date, time: block.time };
}

function openHour(date: string, time: string, isPlaced: boolean) {
  if (isPlaced && caughtMoving) return;

  form.value = { date, time };
}

function openAllDay(date: string, list: CalendarEvent[]) {
  allDayList.value = { date, events: list };
}

function pickAllDay(id: string) {
  const index = allDayOptions.value.findIndex((option) => option.id === id);
  openEvent.value = allDayList.value?.events.at(index) ?? null;
  allDayList.value = null;
}
</script>

<template>
  <div class="phone-calendar">
    <div class="controls">
      <CalendarViewSwitch :shown="days" :month="dates.at(left)?.slice(0, 7)" />
      <Button v-if="!isTodayShown" @click="goToToday">Today</Button>
    </div>

    <Section v-if="hasProblems" class="problems">
      <ListRow v-if="calendar === null">
        Google's events need the newest app
      </ListRow>
      <ListRow v-if="permission === 'denied'">
        Journal isn't allowed to read your calendar
        <template #end>
          <Button @click="attempt(openAppSettings)">
            Open Android's settings
          </Button>
        </template>
      </ListRow>
      <ListRow v-if="calendar !== null && isUnasked">
        Show your Google events here
        <template #end>
          <Button @click="attempt(calendar.allow)">Allow</Button>
        </template>
      </ListRow>
      <ListRow v-for="(line, index) in missing" :key="index">
        {{ line }}
      </ListRow>
      <PhoneLoadFailure
        v-if="calendar !== null && eventsError !== null"
        :message="`Calendar didn't load: ${eventsError}`"
        :retry="calendar.load"
      />
      <PhoneLoadFailure
        v-if="notificationsError !== null"
        :message="`Notifications didn't load: ${notificationsError}`"
        :retry="retryNotifications"
      />
      <PhoneLoadFailure
        v-if="blocksError !== null"
        :message="`Blocked time didn't load: ${blocksError}`"
        :retry="retryBlocks"
      />
      <Alert v-if="actionError !== null">{{ actionError }}</Alert>
    </Section>

    <div class="grid-area">
      <PhoneScreen
        ref="screen"
        class="grid"
        :style="{ '--days': shown }"
        :ready="ready"
        @pointerdown.capture="onPointerDown"
        @scroll="onScroll"
        @scrollend="onScrollEnd"
      >
        <div class="track">
          <div class="gutter" aria-hidden="true">
            <div class="corner">all day</div>
            <div class="hours">
              <span v-for="hour in HOURS" :key="hour" class="hour">
                {{ hour }}
              </span>
            </div>
          </div>
          <template v-for="(date, index) in dates" :key="date">
            <CalendarColumn
              v-if="isNear(index)"
              :date="date"
              :today="today"
              :events="events"
              :notifications="notifications"
              :blocks="blocks"
              :now-minutes="nowMinutes"
              @event="openEvent = $event"
              @all-day="openAllDay"
              @block="openBlock"
              @hour="openHour"
            />
            <div v-else class="calendar-column" />
          </template>
        </div>
      </PhoneScreen>
      <!-- Over the grid, so nothing moves when it goes. -->
      <p v-if="isPending" class="loading" role="status">Loading...</p>
    </div>

    <BlockDialog
      v-if="form !== null"
      :block="form.block"
      :date="form.date"
      :time="form.time"
      @close="form = null"
    />
    <PickDialog
      v-if="allDayList !== null"
      :title="formatHeaderDay(allDayList.date, today)"
      :options="allDayOptions"
      @pick="pickAllDay"
      @close="allDayList = null"
    />
    <CalendarEventDialog
      v-if="openEvent !== null"
      :event="openEvent"
      :today="today"
      @close="openEvent = null"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-calendar {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.controls {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  padding-inline: 0.75rem;

  .choice {
    width: 15rem;
  }
}
.problems {
  flex-shrink: 0;
  padding-inline: 0.75rem;
}
.grid-area {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.loading {
  @include p.note;
  position: absolute;
  bottom: 0.5rem;
  left: 50%;
  z-index: 4;
  margin: 0;
  padding: 0.25rem 0.75rem;
  border-radius: var(--radius-sm);
  background: var(--color-surface-raised);
  transform: translateX(-50%);
  pointer-events: none;
}
// Twice the class, to win over the screen's own padding.
.phone-calendar .grid {
  --gutter: 3rem;
  --hour: 4rem;
  --name: 2.75rem;
  --line: 2.75rem;
  --head: calc(var(--name) + 2 * var(--line) + 1px);

  overflow: auto;
  padding: 0;
  overscroll-behavior: contain;
  container-type: inline-size;
  scroll-snap-type: x mandatory;
  scroll-padding-left: var(--gutter);
}
.track {
  display: flex;
  width: max-content;
}
.gutter {
  position: sticky;
  left: 0;
  z-index: 3;
  flex: none;
  width: var(--gutter);
  background: var(--color-bg);
}
.corner {
  position: sticky;
  top: 0;
  z-index: 1;
  height: var(--head);
  box-sizing: border-box;
  // Beside the all-day lines, under the names' row.
  padding: var(--name) 0.25rem 0 0;
  color: var(--color-text-muted);
  font-size: 0.75rem;
  text-align: right;
  background: var(--color-bg);
  border-bottom: 1px solid var(--color-border);
}
.hour {
  display: block;
  height: var(--hour);
  padding-right: 0.25rem;
  color: var(--color-text-muted);
  font-size: 0.75rem;
  text-align: right;
}
// A column, with content or not: one width, and a place to snap to.
.calendar-column {
  flex: none;
  width: calc((100cqw - var(--gutter)) / var(--days));
  min-width: 0;
  scroll-snap-align: none start;
}
</style>
