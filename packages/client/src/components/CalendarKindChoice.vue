<script setup lang="ts">
import { Choice } from "@journal/ui-common";

import type { NewKind } from "../composables/useNewItem";

// What the calendar's form makes, said under the choice.
const KINDS: { value: NewKind; label: string; says: string }[] = [
  { value: "event", label: "Event", says: "Happens at a time" },
  { value: "todo", label: "Todo", says: "Something to finish" },
  {
    value: "notification",
    label: "Notification",
    says: "Rings, and gathers habits and todos",
  },
];

const kind = defineModel<NewKind>({ required: true });
</script>

<template>
  <div class="calendar-kind-choice">
    <Choice v-model="kind" :options="KINDS" label="Kind" />
    <p class="says">{{ KINDS.find((k) => k.value === kind)?.says }}</p>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.calendar-kind-choice {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.says {
  @include p.note;
  margin: 0;
  text-align: center;
}
</style>
