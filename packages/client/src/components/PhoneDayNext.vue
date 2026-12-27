<script setup lang="ts">
import { ListRow, Section } from "@journal/ui-common";
import { computed } from "vue";
import { useRouter } from "vue-router";

import { useBoundedWait } from "../composables/useBoundedWait";
import { useCalendarEvents } from "../composables/useCalendarEvents";
import { useLoad } from "../composables/useLoad";
import { useNotifications } from "../composables/useNotifications";
import { useNow } from "../composables/useNow";
import { formatDayMinutes } from "../dates";
import { nextTimed } from "../dayColumn";
import { calendarEventsAvailable } from "../shell";

// The day waits this long for the line.
const WAIT_MS = 1000;

// Today's next thing with a time, a row that opens the calendar.
// Keyed by date by the parent: the date is read once.
const props = defineProps<{ date: string; ready: boolean }>();

const emit = defineEmits<{ settled: [] }>();

const router = useRouter();
const now = useNow();

// Null in a browser, and in an app too old to read them.
const calendar = calendarEventsAvailable
  ? useCalendarEvents(() => ({ first: props.date, last: props.date }))
  : null;

const {
  notifications,
  loaded: notificationsLoaded,
  loadNotifications,
} = useNotifications();
const { error: loadError, load } = useLoad();
if (!notificationsLoaded.value) load(loadNotifications);

const eventsSettled = computed(() => {
  if (calendar === null || calendar.error.value !== null) return true;

  const permission = calendar.permission.value;
  if (permission === null) return false;

  return permission !== "granted" || calendar.loaded.value;
});
const isLoaded = computed(
  () =>
    eventsSettled.value &&
    (notificationsLoaded.value || loadError.value !== null),
);
useBoundedWait(
  () => isLoaded.value,
  WAIT_MS,
  () => emit("settled"),
);

// Events or blocked time unread: saying nothing would read as a free day.
const hasFailed = computed(() => {
  const eventsFailed = calendar !== null && calendar.error.value !== null;

  return (
    eventsFailed || (!notificationsLoaded.value && loadError.value !== null)
  );
});

const line = computed(() => {
  // Past midnight this screen is yesterday's.
  if (now.value.date !== props.date) return null;
  if (!isLoaded.value) return "Loading calendar...";
  if (hasFailed.value) return "Calendar didn't load";

  const next = nextTimed(
    props.date,
    now.value.minutes,
    calendar?.events.value ?? [],
    notifications.value,
  );
  if (next === undefined) return null;

  return `Next: ${formatDayMinutes(next.start)} ${next.title}`;
});

function open() {
  return router.push({ name: "phone-calendar", query: { from: "day" } });
}
</script>

<template>
  <Section v-if="ready && line !== null">
    <ListRow opens @open="open">
      <span class="line">{{ line }}</span>
    </ListRow>
  </Section>
</template>

<style scoped lang="scss">
// A title is someone else's, of any length.
.line {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
