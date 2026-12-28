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
import { DateTime, Duration } from "luxon";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";

import type { JournalEvent, Task } from "../api";

import { missingCalendars } from "../calendarEvents";
import { clampColumn, isDrawn, labelEvery } from "../calendarGesture";
import CalendarColumn from "../components/CalendarColumn.vue";
import CalendarEventDialog from "../components/CalendarEventDialog.vue";
import CalendarNewDialog from "../components/CalendarNewDialog.vue";
import CalendarTimeBox from "../components/CalendarTimeBox.vue";
import CalendarTimeBoxBar from "../components/CalendarTimeBoxBar.vue";
import CalendarViewSwitch from "../components/CalendarViewSwitch.vue";
import EventDialog from "../components/EventDialog.vue";
import NotificationDialog from "../components/NotificationDialog.vue";
import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import PhoneTodoDialog from "../components/PhoneTodoDialog.vue";
import { useAction } from "../composables/useAction";
import { useCalendarEvents } from "../composables/useCalendarEvents";
import { useCalendarGesture } from "../composables/useCalendarGesture";
import { useCalendarItems } from "../composables/useCalendarItems";
import { useCalendarView } from "../composables/useCalendarView";
import { useTappedPlace } from "../composables/useNotificationTap";
import { useNow } from "../composables/useNow";
import { useTimeBox } from "../composables/useTimeBox";
import { useToday } from "../composables/useToday";
import { clockTimeAt, formatHourLabel } from "../dates";
import {
  allDayOn,
  calendarDates,
  calendarRange,
  DAY_MINUTES,
  DAYS_EACH_WAY,
  dayFromQuery,
} from "../dayColumn";
import type { JournalNotification } from "../notifications";
import {
  type CalendarEvent,
  calendarEventsAvailable,
  openAppSettings,
} from "../shell";
import { boxAt, dateUnder, scrollToShow, type TimeBox } from "../timeBox";

// The phone's events and the journal's own, a column a day.

// Columns with content on each side of those shown.
const BUFFER_DAYS = 7;
const OTHER_DAY_MINUTES = 7 * 60;
const BEFORE_NOW_MINUTES = 60;
// All-day lines shown at once, open. More scroll.
const MOST_ALL_DAY = 3;
// Where a new event starts, switched from all day to timed.
const ALL_DAY_START = 9 * 60;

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

// ============= The journal's =============

const {
  notifications,
  journal,
  settled: journalSettled,
  error: journalError,
  retry: retryJournal,
} = useCalendarItems();

const isPending = computed(
  () => (calendar !== null && !calendar.settled.value) || !journalSettled.value,
);
const hasProblems = computed(
  () =>
    calendar === null ||
    permission.value === "denied" ||
    isUnasked.value ||
    missing.value.length > 0 ||
    eventsError.value !== null ||
    journalError.value !== null ||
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
  slidFrom,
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

// Every column a slide passes has its content.
const isNear = (index: number): boolean => {
  const from = slidFrom.value;

  return isDrawn(index, left.value, from, shown.value, BUFFER_DAYS);
};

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
  const counts = onScreen.map((date) => {
    const held = allDayOn(date, events.value, journal.value);
    // One more where a tap on the strip adds.
    return held.length + (date >= today.value ? 1 : 0);
  });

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
    // A day gone takes no box.
    if (box.value !== null && box.value.date < now) dropBox();
    calendar?.load();
  },
  { flush: "post" },
);

// ============= Dialogs =============

const openEvent = ref<CalendarEvent | null>(null);
const openTask = ref<Task | null>(null);
const openNotification = ref<JournalNotification | null>(null);
// The event tapped, and the day of it.
const form = ref<{ event: JournalEvent; on: string; at: string } | null>(null);
// Where a new thing starts, and ends.
type Start = {
  day: string;
  at: string;
  end?: string;
  startsAllDay?: boolean;
};
const adding = ref<Start | null>(null);

function openOwn(event: JournalEvent, on: string) {
  const at = event.time ?? clockTimeAt(ALL_DAY_START);
  form.value = { event, on, at };
}

function openAllDay(day: string) {
  adding.value = { day, at: clockTimeAt(ALL_DAY_START), startsAllDay: true };
}

// ============= The box for a new thing =============

const { box, dropBox } = useTimeBox();
const boxBar = useTemplateRef("boxBar");

onBeforeUnmount(dropBox);

// Whatever opens takes the box with it.
watch(
  () =>
    openEvent.value ??
    openTask.value ??
    openNotification.value ??
    form.value ??
    adding.value,
  (opened) => {
    if (opened !== null) dropBox();
  },
);

// Scrolls just enough, where the head or the screen's end hides it.
const showBox = ({ start, end }: TimeBox) => {
  const scroller = screen.value?.scroller;
  const corner = scroller?.querySelector<HTMLElement>(".corner");
  if (!scroller || !corner) return;

  const head = corner.offsetHeight;
  const downAt = (minutes: number) => head + (minutes / 60) * hourHeight.value;
  scroller.scrollTop = scrollToShow({
    scrollTop: scroller.scrollTop,
    height: scroller.clientHeight,
    head,
    top: downAt(start),
    bottom: downAt(end),
  });
};

// A tap on an empty place: a new box, or the one there moved, its length kept.
async function drawBox(date: string, start: number, isPlaced: boolean) {
  const length = box.value ? box.value.end - box.value.start : undefined;
  const drawn = boxAt(date, start, length);
  box.value = drawn;
  // The box and its bar are drawn first.
  await nextTick();
  showBox(drawn);
  if (!isPlaced) boxBar.value?.focusCreate();
}

// Kept when nothing differs, so a drag redraws only on a step.
const keepBox = (next: TimeBox) => {
  const held = box.value;
  const isSame =
    held !== null &&
    held.date === next.date &&
    held.start === next.start &&
    held.end === next.end;
  if (!isSame) box.value = next;
};

// A finger moving the whole box takes it to the day under it.
function dragBox(next: TimeBox, x: number | null) {
  const scroller = screen.value?.scroller;
  const gutter = scroller?.querySelector(".gutter");
  const width = columnWidth();
  if (x === null || !scroller || !gutter || width === 0) {
    keepBox(next);
    return;
  }

  const date = dateUnder({
    offset: x - gutter.getBoundingClientRect().right,
    width,
    at: scroller.scrollLeft / width,
    shown: shown.value,
    dates: dates.value,
    today: today.value,
  });
  keepBox({ ...next, date });
}

function createFromBox() {
  if (box.value === null) return;

  const { date, start, end } = box.value;
  adding.value = { day: date, at: clockTimeAt(start), end: clockTimeAt(end) };
}

// ============= A tapped notification =============

const { calendarSpot } = useTappedPlace();

watch(
  [calendarSpot, ready, today],
  () => {
    const spot = calendarSpot.value;
    if (spot === null || !ready.value) return;
    // A new date moves the columns first.
    if (today.value !== DateTime.now().toISODate()) return;

    calendarSpot.value = null;
    const index = dates.value.indexOf(dayFromQuery(spot.day, today.value));
    moveTo(clampColumn(index, shown.value, dates.value.length));
    nameLeft();

    const { event } = spot;
    if (event === null) return;

    if (event.time !== null) {
      const minutes = Duration.fromISOTime(event.time).as("minutes");
      scrollToMinutes(minutes - BEFORE_NOW_MINUTES);
    }
    openOwn(event, spot.day);
  },
  { flush: "post" },
);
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
        v-if="journalError !== null"
        :message="`The journal didn't load: ${journalError}`"
        :retry="retryJournal"
      />
      <Alert v-if="actionError !== null">{{ actionError }}</Alert>
    </Section>

    <div class="grid-area">
      <PhoneScreen
        ref="screen"
        class="grid"
        scrolls-itself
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
              :journal="journal"
              :hour-height="hourHeight"
              :all-day-open="allDayOpen"
              :now-minutes="nowMinutes"
              @event="openEvent = $event"
              @open-all-day="allDayOpen = true"
              @journal-event="openOwn"
              @todo="openTask = $event"
              @notification="openNotification = $event"
              @hour="drawBox"
              @all-day-tap="openAllDay"
            />
            <div v-else class="calendar-column" />
          </template>
          <CalendarTimeBox
            v-if="box !== null"
            :box="box"
            :column="dates.indexOf(box.date)"
            :hour-height="hourHeight"
            @change="dragBox"
          />
        </div>
      </PhoneScreen>
      <!-- Over the grid, so nothing moves when it goes. -->
      <p v-if="isPending" class="loading" role="status">Loading...</p>
    </div>

    <Teleport v-if="box !== null" defer to="#phone-tabs-slot">
      <CalendarTimeBoxBar
        ref="boxBar"
        :box="box"
        :today="today"
        @cancel="dropBox"
        @create="createFromBox"
      />
    </Teleport>

    <EventDialog
      v-if="form !== null"
      :event="form.event"
      :on="form.on"
      :day="form.on"
      :at="form.at"
      @close="form = null"
    />
    <CalendarNewDialog
      v-if="adding !== null"
      :day="adding.day"
      :at="adding.at"
      :end="adding.end"
      :starts-all-day="adding.startsAllDay"
      @close="adding = null"
    />
    <NotificationDialog
      v-if="openNotification !== null"
      :notification="openNotification"
      @close="openNotification = null"
    />
    <PhoneTodoDialog
      v-if="openTask !== null"
      :task="openTask"
      @close="openTask = null"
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
  --name: 2rem;
  --line: 1.5rem;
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
  // What the box is placed against.
  position: relative;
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
