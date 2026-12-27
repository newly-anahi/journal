<script setup lang="ts">
import { Alert, Button, ListRow, Section } from "@journal/ui-common";
import { DateTime } from "luxon";
import { computed } from "vue";

import { eventsOn, eventsStarting, startDay } from "../calendarEvents";
import { useAction } from "../composables/useAction";
import { useCalendarEvents } from "../composables/useCalendarEvents";
import { useToday } from "../composables/useToday";
import { formatClockTime, formatHeaderDay, formatTimeRange } from "../dates";
import { type CalendarEvent, openAppSettings } from "../shell";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";

// A plain list of the phone's events, to check they can be read.

const DAYS_LISTED = 7;
const MONTHS_CHECKED = 12;
const GOOGLE_ACCOUNT_TYPE = "com.google";

const today = useToday();
const fromToday = (shift: { days?: number; months?: number }) => {
  return DateTime.fromISO(today.value).plus(shift).toISODate()!;
};
const past = () => ({
  first: fromToday({ months: -MONTHS_CHECKED }),
  last: today.value,
});
const ahead = () => ({
  first: today.value,
  last: fromToday({ months: MONTHS_CHECKED }),
});

const { permission, events, calendars, loaded, error, load, allow } =
  useCalendarEvents(() => ({ first: past().first, last: ahead().last }));
const { error: actionError, attempt } = useAction();

// ============= What's listed =============

// Today and the six days after, those with events.
const days = computed(() => {
  const dates = Array.from({ length: DAYS_LISTED }, (_, i) =>
    fromToday({ days: i }),
  );
  const all = dates.map((date) => ({
    date,
    events: eventsOn(events.value, date),
  }));

  return all.filter((day) => day.events.length > 0);
});

const ends = computed(() => [
  {
    label: "Earliest event, last 12 months",
    event: eventsStarting(events.value, past()).at(0),
  },
  {
    label: "Latest event, next 12 months",
    event: eventsStarting(events.value, ahead()).at(-1),
  },
]);

const missingGoogle = computed(() => {
  const google = calendars.value.filter(
    (c) => c.accountType === GOOGLE_ACCOUNT_TYPE,
  );
  if (google.length === 0) return "No Google calendar on this phone";
  if (!google.some((c) => c.synced)) {
    return "No Google calendar is synced to this phone";
  }

  return null;
});

const calendarLines = computed(() => {
  return calendars.value.map((calendar) => {
    const marks = [
      ...(calendar.visible ? [] : ["hidden"]),
      ...(calendar.synced ? [] : ["not synced"]),
    ];
    const name = calendar.name ?? "";

    return marks.length === 0 ? name : `${name} (${marks.join(", ")})`;
  });
});

const timeOf = (event: CalendarEvent): string => {
  if (event.allDay) return "All day";

  const start = formatClockTime(event.start);
  return formatTimeRange(start, formatClockTime(event.end));
};
</script>

<template>
  <Section title="Google Calendar" class="calendar-check">
    <PhoneLoadFailure
      v-if="error !== null"
      :message="`Calendar didn't load: ${error}`"
      :retry="load"
    />
    <ListRow v-if="permission === 'denied'">
      Journal isn't allowed to read your calendar
      <template #end>
        <Button @click="attempt(openAppSettings)">
          Open Android's settings
        </Button>
      </template>
    </ListRow>
    <ListRow
      v-else-if="
        permission === 'prompt' || permission === 'prompt-with-rationale'
      "
    >
      Show your Google events here
      <template #end>
        <Button @click="attempt(allow)">Allow</Button>
      </template>
    </ListRow>
    <template v-else-if="loaded">
      <ListRow v-if="missingGoogle !== null">{{ missingGoogle }}</ListRow>
      <ListRow v-if="days.length === 0">No events in the next 7 days</ListRow>
      <ListRow v-for="day in days" :key="day.date">
        {{ formatHeaderDay(day.date, today) }}
        <template #below>
          <span
            v-for="event in day.events"
            :key="`${event.id}-${event.start}`"
            class="event"
          >
            <span>{{ timeOf(event) }} {{ event.title }}</span>
            <span v-if="event.place">{{ event.place }}</span>
          </span>
        </template>
      </ListRow>
      <ListRow v-for="end in ends" :key="end.label">
        {{ end.label }}
        <template #below>
          <span v-if="end.event">
            {{ formatHeaderDay(startDay(end.event), today) }}
            {{ end.event.title }}
          </span>
          <span v-else>None</span>
        </template>
      </ListRow>
      <ListRow>
        Calendars
        <template #below>
          <span v-for="(line, i) in calendarLines" :key="i">{{ line }}</span>
          <span v-if="calendarLines.length === 0">None</span>
        </template>
      </ListRow>
    </template>
    <ListRow v-else-if="error === null">Loading...</ListRow>
    <Alert v-if="actionError !== null">{{ actionError }}</Alert>
  </Section>
</template>

<style scoped lang="scss">
.event {
  display: flex;
  flex-direction: column;
  padding-block: 0.25rem;
}
</style>
