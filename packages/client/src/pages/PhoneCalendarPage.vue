<script setup lang="ts">
import {
  Alert,
  Button,
  Icon,
  IconButton,
  ListRow,
  Section,
} from "@journal/ui-common";
import { ChevronDown, ChevronUp } from "lucide-vue-next";
import { DateTime } from "luxon";
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";

import BlockDialog from "../components/BlockDialog.vue";
import { missingCalendars } from "../calendarEvents";
import { clampColumn, labelEvery, leastMinutes } from "../calendarGesture";
import CalendarColumn from "../components/CalendarColumn.vue";
import CalendarEventDialog from "../components/CalendarEventDialog.vue";
import CalendarViewSwitch from "../components/CalendarViewSwitch.vue";
import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import { useAction } from "../composables/useAction";
import { useBlockedTime } from "../composables/useBlockedTime";
import { useCalendarGesture } from "../composables/useCalendarGesture";
import { useCalendarEvents } from "../composables/useCalendarEvents";
import { useCalendarView } from "../composables/useCalendarView";
import { useNow } from "../composables/useNow";
import { useToday } from "../composables/useToday";
import { formatHourLabel } from "../dates";
import {
  allDayOn,
  calendarDates,
  calendarRange,
  DAY_MINUTES,
  DAYS_EACH_WAY,
  dayFromQuery,
  type TimedEvent,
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
// All-day lines shown at once, open. More scroll.
const MOST_ALL_DAY = 3;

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
  journalEvents,
  settled: blockedSettled,
  error: blockedError,
  retry: retryBlocked,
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
    blockedError.value !== null ||
    actionError.value !== null,
);

// ============= The columns =============

const { view, retaps, leftDay } = useCalendarView();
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

// ============= The address =============

// The header follows the left column, a swipe still on included.
watch(
  () => dates.value.at(left.value),
  (day) => (leftDay.value = day ?? null),
  { immediate: true },
);
onBeforeUnmount(() => (leftDay.value = null));

// The address names the left column. Today goes unnamed, so it follows a new
// date with no navigation to cut off the one going to Today.
function nameLeft() {
  const day = dates.value.at(left.value);
  if (route.name !== "phone-calendar") return;
  if (dayFromQuery(route.query.day, today.value) === day) return;

  // What opened the columns is kept: Back and the day it names need it.
  const { from } = route.query;
  const query = day === today.value ? { from } : { day, from };
  router.replace({ name: "phone-calendar", query });
}

// ============= Touches =============

const {
  hourHeight,
  moveTo,
  onTouchStart,
  onTouchMove,
  onTouchEnd,
  onTouchCancel,
  onPointerDown,
  onScroll,
  onClick,
  onFocusIn,
} = useCalendarGesture({
  scroller: () => screen.value?.scroller,
  left,
  shown,
  count: () => dates.value.length,
  columnWidth,
  settled: nameLeft,
});

const hourLabels = computed(() => {
  const every = labelEvery(hourHeight.value);

  return Array.from({ length: 24 }, (_, hour) =>
    hour % every === 0 ? formatHourLabel(hour) : "",
  );
});

// ============= All day =============

// Closed again on the next visit.
const allDayOpen = ref(false);
// The lines the fullest day shown needs.
const allDayLines = computed(() => {
  const onScreen = dates.value.slice(left.value, left.value + shown.value);
  const counts = onScreen.map((date) => allDayOn(date, events.value).length);

  return Math.min(MOST_ALL_DAY, Math.max(1, ...counts));
});

// ============= Moving =============

const showToday = () => {
  moveTo(DAYS_EACH_WAY);
  scrollToMinutes(nowMinutes.value - BEFORE_NOW_MINUTES);
};

const goToToday = () => {
  showToday();
  nameLeft();
};

onMounted(() => {
  moveTo(clampColumn(left.value, shown.value, dates.value.length));
  nameLeft();
  const isToday = openedOn === today.value;
  scrollToMinutes(
    isToday ? nowMinutes.value - BEFORE_NOW_MINUTES : OTHER_DAY_MINUTES,
  );
  ready.value = true;
});

// The Calendar tab, tapped again: its own navigation names Today.
watch(retaps, showToday);

// Another width of column: the same day stays on the left.
watch(shown, () => moveTo(left.value), { flush: "post" });

// A new date moves every column, and the reach of what's read.
watch(
  today,
  (now, before) => {
    const moved = DateTime.fromISO(now).diff(DateTime.fromISO(before), "days");
    // Today on the left stays there: its place among the dates never moves.
    const shift = left.value === DAYS_EACH_WAY ? 0 : Math.round(moved.days);
    moveTo(Math.max(0, left.value - shift));
    nameLeft();
    calendar?.load();
  },
  { flush: "post" },
);

// ============= Dialogs =============

const openEvent = ref<CalendarEvent | null>(null);
// The form's block, or where a new one starts.
type Form = { block?: TimedEvent; date: string; time: string };
const form = ref<Form | null>(null);

function openBlock(block: TimedEvent) {
  form.value = { block, date: block.start_date, time: block.time };
}

function openHour(date: string, time: string) {
  form.value = { date, time };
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
        v-if="blockedError !== null"
        :message="`Blocked time didn't load: ${blockedError}`"
        :retry="retryBlocked"
      />
      <Alert v-if="actionError !== null">{{ actionError }}</Alert>
    </Section>

    <div class="grid-area">
      <PhoneScreen
        ref="screen"
        class="grid"
        :class="{ 'all-day-open': allDayOpen }"
        :style="{
          '--days': shown,
          '--hour': `${hourHeight}px`,
          '--lines': allDayLines,
        }"
        :ready="ready"
        @touchstart="onTouchStart"
        @touchmove="onTouchMove"
        @touchend="onTouchEnd"
        @touchcancel="onTouchCancel"
        @pointerdown.capture="onPointerDown"
        @click.capture="onClick"
        @focusin="onFocusIn"
        @scroll="onScroll"
      >
        <div class="track">
          <div class="gutter">
            <div class="corner">
              <IconButton
                :aria-label="
                  allDayOpen ? 'Hide all-day events' : 'Show all-day events'
                "
                :aria-expanded="allDayOpen"
                @click="allDayOpen = !allDayOpen"
              >
                <Icon :icon="allDayOpen ? ChevronUp : ChevronDown" :size="20" />
              </IconButton>
            </div>
            <div class="hours" aria-hidden="true">
              <span
                v-for="(label, hour) in hourLabels"
                :key="hour"
                class="hour"
              >
                {{ label }}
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
              :journal-events="journalEvents"
              :all-day-open="allDayOpen"
              :shortest="leastMinutes(hourHeight)"
              :now-minutes="nowMinutes"
              @event="openEvent = $event"
              @open-all-day="allDayOpen = true"
              @journal-event="openBlock"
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
  --name: 2.75rem;
  --line: 2.75rem;
  --strip: 0.75rem;
  --head: calc(var(--name) + var(--strip) + 1px);

  // Sideways is scrolled by the swipe alone.
  overflow: hidden auto;
  padding: 0;
  overscroll-behavior: contain;
  container-type: inline-size;
  // Both ways, so no slanted scroll is dropped, and no browser zoom.
  touch-action: pan-x pan-y;

  &.all-day-open {
    --strip: calc(var(--lines) * var(--line));
  }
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
  // Its arrow sits beside the all-day strip.
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: var(--color-bg);
  border-bottom: 1px solid var(--color-border);
}
.corner .icon-button {
  width: 2.75rem;
  height: 2.75rem;
}
.hour {
  display: block;
  height: var(--hour);
  padding-right: 0.25rem;
  color: var(--color-text-muted);
  font-size: 0.75rem;
  text-align: right;
}
// A column, with content or not: one width.
.calendar-column {
  flex: none;
  width: calc((100cqw - var(--gutter)) / var(--days));
  min-width: 0;
}
</style>
