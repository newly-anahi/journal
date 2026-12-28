<script setup lang="ts">
import { Field, TextInput } from "@journal/ui-common";
import { computed, watch } from "vue";

import { lengthLine } from "../formValues";
import { movedEnd } from "../notificationEnd";
import { isTime } from "../notifications";

// A form's start and end. The end moves with the start, keeping the length.
// One before the start is the next day's. Neither box stays empty. The length
// is said under them, and the caller says what's wrong with equal times.
const props = defineProps<{
  /** The end is kept, and has no box. */
  startOnly?: boolean;
}>();

const time = defineModel<string>("time", { required: true });
const end = defineModel<string>("end", { required: true });

// The last whole start, as a box being retyped reads "".
let start = time.value;
watch(time, (next) => {
  if (!isTime(next)) return;

  if (start !== "") end.value = movedEnd(end.value, start, next);
  start = next;
});

// The last whole end, for a box left empty.
let lastEnd = end.value;
watch(end, (next) => {
  if (isTime(next)) lastEnd = next;
});

// On leaving a box, as one being retyped is empty too.
function refill() {
  if (!isTime(time.value)) time.value = start;
  if (!isTime(end.value)) end.value = lastEnd;
}

const length = computed(() =>
  props.startOnly ? "" : lengthLine(time.value, end.value),
);
</script>

<template>
  <div class="time-span-fields">
    <div class="times">
      <Field label="Start">
        <TextInput v-model="time" type="time" @blur="refill" />
      </Field>
      <Field v-if="!startOnly" label="End">
        <TextInput v-model="end" type="time" @blur="refill" />
      </Field>
    </div>
    <p v-if="length !== ''" class="length">{{ length }}</p>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.time-span-fields {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.length {
  @include p.note;
  margin: 0;
}
.times {
  display: flex;
  gap: 0.5rem;

  .field {
    flex: 1;
  }
}
</style>
