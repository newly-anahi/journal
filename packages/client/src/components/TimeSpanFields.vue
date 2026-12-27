<script setup lang="ts">
import { Alert, Field, TextInput } from "@journal/ui-common";
import { computed, watch } from "vue";

import { movedEnd } from "../notificationEnd";
import { isTime } from "../notifications";

// A form's start and end. The end moves with the start, keeping the length.
// One before the start is the next day's.
defineProps<{ endLabel: string }>();

const time = defineModel<string>("time", { required: true });
const end = defineModel<string>("end", { required: true });

// The last whole start, as a box being retyped reads "".
let start = time.value;
watch(time, (next) => {
  if (!isTime(next)) return;

  if (start !== "") end.value = movedEnd(end.value, start, next);
  start = next;
});

const isEndAtStart = computed(
  () => isTime(time.value) && end.value === time.value,
);
</script>

<template>
  <Field label="Start">
    <TextInput v-model="time" type="time" />
  </Field>
  <Field :label="endLabel">
    <TextInput v-model="end" type="time" />
    <Alert v-if="isEndAtStart">The end can't be the same as the start</Alert>
  </Field>
</template>
