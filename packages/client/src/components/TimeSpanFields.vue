<script setup lang="ts">
import { Alert, Field, TextInput } from "@journal/ui-common";
import { computed, watch } from "vue";

import { lengthLine } from "../formValues";
import { movedEnd } from "../notificationEnd";
import { isTime } from "../notifications";

// A form's start and end. The end moves with the start, keeping the length.
// One before the start is the next day's.
const props = defineProps<{
  endLabel: string;
  /**
   * Neither box stays empty. The length is said under them, and the caller
   * says what's wrong with equal times.
   */
  whole?: boolean;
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
  if (!props.whole) return;

  if (!isTime(time.value)) time.value = start;
  if (!isTime(end.value)) end.value = lastEnd;
}

const length = computed(() => lengthLine(time.value, end.value));
const isEndAtStart = computed(
  () => isTime(time.value) && end.value === time.value,
);
</script>

<template>
  <div class="time-span-fields">
    <div class="times">
      <Field label="Start">
        <TextInput v-model="time" type="time" @blur="refill" />
      </Field>
      <Field :label="endLabel">
        <TextInput v-model="end" type="time" @blur="refill" />
      </Field>
    </div>
    <template v-if="whole">
      <p v-if="length !== ''" class="length">{{ length }}</p>
    </template>
    <Alert v-else-if="isEndAtStart">
      The end can't be the same as the start
    </Alert>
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
// The boxes line up under a label of two lines.
.times {
  display: flex;
  align-items: flex-end;
  gap: 0.5rem;

  .field {
    flex: 1;
  }
}
</style>
