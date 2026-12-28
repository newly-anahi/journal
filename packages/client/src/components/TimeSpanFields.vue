<script setup lang="ts">
import { PickBox } from "@journal/ui-common";
import { computed, useTemplateRef, watch } from "vue";

import { formatTime } from "../dates";
import { nextDayLine } from "../formValues";
import { movedEnd } from "../notificationEnd";
import { isTime } from "../notifications";

// A form's start and end. The end moves with the start, keeping the length.
// One before the start is the next day's, said under them. The caller says
// what's wrong with equal times.
const props = defineProps<{
  /** The end is kept, and has no box. */
  startOnly?: boolean;
}>();

const time = defineModel<string>("time", { required: true });
const end = defineModel<string>("end", { required: true });

// The last whole start: what the end moves from.
let start = time.value;
watch(time, (next) => {
  if (!isTime(next)) return;

  if (start !== "") end.value = movedEnd(end.value, start, next);
  start = next;
});

const wordsOf = (value: string) => (isTime(value) ? formatTime(value) : "");

const nextDay = computed(() =>
  props.startOnly ? "" : nextDayLine(time.value, end.value),
);

const startBox = useTemplateRef("startBox");

defineExpose({ openStart: () => startBox.value?.open() });
</script>

<template>
  <div class="time-span-fields">
    <div class="times">
      <PickBox
        ref="startBox"
        v-model="time"
        type="time"
        label="Start"
        :words="wordsOf(time)"
      />
      <template v-if="!startOnly">
        <span aria-hidden="true">&ndash;</span>
        <PickBox v-model="end" type="time" label="End" :words="wordsOf(end)" />
      </template>
    </div>
    <p v-if="nextDay !== ''" class="next-day">{{ nextDay }}</p>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.time-span-fields {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.next-day {
  @include p.note;
  margin: 0;
}
// The end goes under the start where large text leaves no room.
.times {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
}
</style>
