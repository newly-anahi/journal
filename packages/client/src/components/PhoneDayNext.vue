<script setup lang="ts">
import { Icon, ListRow, Section } from "@journal/ui-common";
import { Calendar } from "lucide-vue-next";
import { computed } from "vue";
import { useRouter } from "vue-router";

import { useBoundedWait } from "../composables/useBoundedWait";
import { useCalendarEvents } from "../composables/useCalendarEvents";
import { useCalendarItems } from "../composables/useCalendarItems";
import { type Said, useKeptLine } from "../composables/useKeptLine";
import { useNow } from "../composables/useNow";
import { clockTimeAt, formatTime } from "../dates";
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
  ? useCalendarEvents(() => ({ first: props.date, last: props.date }), {
      isKept: true,
    })
  : null;

const {
  notifications,
  journal,
  settled: journalSettled,
  error: journalError,
} = useCalendarItems();

const isLoaded = computed(
  () => (calendar === null || calendar.settled.value) && journalSettled.value,
);
useBoundedWait(
  () => isLoaded.value,
  WAIT_MS,
  () => emit("settled"),
);

// Anything with a time unread: saying nothing would read as a free day.
const hasFailed = computed(() => {
  const eventsFailed = calendar !== null && calendar.error.value !== null;

  return eventsFailed || journalError.value !== null;
});

// What there is to say: how the load went, or the next thing and its time.
const said = computed((): Said | null => {
  if (!isLoaded.value) return { text: "Loading calendar..." };
  if (hasFailed.value) return { text: "Calendar didn't load" };

  const next = nextTimed(
    props.date,
    now.value.minutes,
    calendar?.events.value ?? [],
    notifications.value,
    journal.value,
  );
  if (next === undefined) return null;

  const time = formatTime(clockTimeAt(next.start));
  return { text: next.title, at: ` at ${time}` };
});

const kept = useKeptLine(props.date, () => said.value, {
  isShown: () => props.ready,
  hasFailed: () => hasFailed.value,
});
// Past midnight this screen is yesterday's.
const line = computed(() =>
  now.value.date === props.date ? kept.value : null,
);

function open() {
  return router.push({ name: "phone-calendar", query: { from: "day" } });
}
</script>

<template>
  <Section v-if="ready && line !== null">
    <ListRow opens @open="open">
      <template #start>
        <Icon :icon="Calendar" :size="20" class="calendar" />
      </template>
      <span class="next">
        <span v-if="line.at !== undefined" class="heard">Next: </span>
        <span class="line">{{ line.text }}</span>
        <span v-if="line.at !== undefined" class="at">{{ line.at }}</span>
      </span>
    </ListRow>
  </Section>
</template>

<style scoped lang="scss">
.calendar {
  flex-shrink: 0;
  color: var(--color-flower);
}
.next {
  display: flex;
}
// A title is someone else's, of any length: the time stays.
.line {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.at {
  flex-shrink: 0;
  white-space: pre;
}
// Off screen, for a screen reader.
.heard {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
