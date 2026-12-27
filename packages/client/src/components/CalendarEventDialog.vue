<script setup lang="ts">
import { Button, Modal } from "@journal/ui-common";
import { DateTime } from "luxon";
import { computed } from "vue";

import { eventTitle } from "../calendarEvents";
import { formatClockTime, formatHeaderDay, formatTimeRange } from "../dates";
import { descriptionText, linkParts } from "../eventDescription";
import type { CalendarEvent } from "../shell";
import LinkedText from "./LinkedText.vue";
import MapLink from "./MapLink.vue";

// One of the phone's events, to read. All of its text is someone else's: it's
// only ever interpolated. Mounted only while open.
const props = defineProps<{ event: CalendarEvent; today: string }>();

const emit = defineEmits<{ close: [] }>();

const dayName = (date: string) => formatHeaderDay(date, props.today);

const when = computed(() => {
  const { event } = props;
  if (event.allDay) {
    // The end is the day after its last.
    const end = DateTime.fromISO(event.end, { zone: "utc" });
    const last = end.minus({ days: 1 }).toISODate()!;
    if (last <= event.start) return dayName(event.start);

    return formatTimeRange(dayName(event.start), dayName(last));
  }

  const firstDay = DateTime.fromMillis(event.start).toISODate()!;
  const lastDay = DateTime.fromMillis(event.end).toISODate()!;
  const start = formatClockTime(event.start);
  const end = formatClockTime(event.end);
  if (firstDay === lastDay) {
    return `${dayName(firstDay)}, ${formatTimeRange(start, end)}`;
  }

  return formatTimeRange(
    `${dayName(firstDay)}, ${start}`,
    `${dayName(lastDay)}, ${end}`,
  );
});

// The browser's parser runs and loads nothing.
const parseHtml = (html: string) => {
  return new DOMParser().parseFromString(html, "text/html").body;
};

const parts = computed(() => {
  const description = props.event.description ?? "";

  return linkParts(descriptionText(description, parseHtml));
});

// A video call's place is a link: a map search wouldn't open it.
const placeParts = computed(() => linkParts(props.event.place ?? ""));
const isPlaceLinked = computed(() =>
  placeParts.value.some((part) => part.href !== undefined),
);
</script>

<template>
  <Modal
    :model-value="true"
    :title="eventTitle(event)"
    @update:model-value="emit('close')"
  >
    <div class="calendar-event-dialog">
      <p>{{ when }}</p>
      <p v-if="isPlaceLinked" class="written">
        <LinkedText :parts="placeParts" />
      </p>
      <MapLink v-else-if="event.place" :location="event.place" />
      <p v-if="parts.length > 0" class="written">
        <LinkedText :parts="parts" />
      </p>
      <p class="calendar">{{ event.calendar }}</p>
      <div class="actions">
        <Button @click="emit('close')">Close</Button>
      </div>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.calendar-event-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  color: var(--color-text);
  overflow-wrap: anywhere;

  p {
    margin: 0;
  }
}
// Line breaks as written.
.written {
  white-space: pre-wrap;
}
.calendar {
  @include p.note;
}
.actions {
  display: flex;
  justify-content: flex-end;
}
</style>
