<script setup lang="ts">
import { reactive, ref } from "vue";

import type { NewItem, NewKind } from "../composables/useNewItem";
import { endAfter } from "../notificationEnd";
import CalendarKindChoice from "./CalendarKindChoice.vue";
import EventDialog from "./EventDialog.vue";
import NotificationDialog from "./NotificationDialog.vue";
import PhoneTodoDialog from "./PhoneTodoDialog.vue";

// A new event, todo or notification from a tap in the calendar: each kind's
// own form, with the choice on top. Mounted only while open.
const props = defineProps<{
  day: string;
  at: string;
  /** Left out: an hour after `at`. */
  end?: string;
  startsAllDay?: boolean;
}>();

const emit = defineEmits<{ close: [] }>();

const kind = ref<NewKind>("event");
// One for the three forms, which write into it.
const item = reactive<NewItem>({
  name: "",
  day: props.day,
  isTimed: !props.startsAllDay,
  time: props.at,
  end: props.end ?? endAfter(props.at, 60),
  extraDays: 0,
});
</script>

<template>
  <EventDialog
    v-if="kind === 'event'"
    :item="item"
    :day="day"
    :at="at"
    :end="end"
    :starts-all-day="startsAllDay"
    @close="emit('close')"
  >
    <template #kind>
      <CalendarKindChoice v-model="kind" />
    </template>
  </EventDialog>
  <PhoneTodoDialog
    v-else-if="kind === 'todo'"
    :item="item"
    :day="day"
    :at="startsAllDay ? undefined : at"
    :end="end"
    @close="emit('close')"
  >
    <template #kind>
      <CalendarKindChoice v-model="kind" />
    </template>
  </PhoneTodoDialog>
  <NotificationDialog
    v-else
    :item="item"
    :at="at"
    :end="end"
    @close="emit('close')"
  >
    <template #kind>
      <CalendarKindChoice v-model="kind" />
    </template>
  </NotificationDialog>
</template>
