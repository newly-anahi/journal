<script setup lang="ts">
import { Choice } from "@journal/ui-common";
import { useRoute, useRouter } from "vue-router";

import {
  type CalendarView,
  useCalendarView,
} from "../composables/useCalendarView";

// 1 day, 3 days or Month, on top of both calendar screens. It replaces the
// address, so Back never walks through views.
const props = defineProps<{
  shown: CalendarView;
  /** The month Month opens on. */
  month?: string;
}>();

const route = useRoute();
const router = useRouter();
const { view } = useCalendarView();

const VIEWS = [
  { value: "1" as const, label: "1 day" },
  { value: "3" as const, label: "3 days" },
  { value: "month" as const, label: "Month" },
];

// Month keeps itself, once it shows.
function pick(next: CalendarView) {
  const { from } = route.query;
  if (next === "month") {
    // The columns Month opened have no Month to hand on.
    const opener = from === "month" ? undefined : from;
    const query = { month: props.month, from: opener };
    router.replace({ name: "phone-month", query });
    return;
  }

  view.value = next;
  if (route.name === "phone-month") {
    router.replace({ name: "phone-calendar", query: { from } });
  }
}
</script>

<template>
  <Choice
    class="calendar-view-switch"
    :model-value="shown"
    :options="VIEWS"
    label="Calendar view"
    @update:model-value="pick"
  />
</template>
