<script setup lang="ts">
import { DateTime } from "luxon";
import { computed } from "vue";

import { useNow } from "../composables/useNow";
import { isRingPast, notifyChoices } from "../formValues";
import { isTime } from "../notifications";

// How long before the start it rings, saying when that moment is gone.
const props = defineProps<{
  /** The day it starts, "" when a later one rings anyway. */
  date: string;
  time: string;
  /** A stored ring, picked from too when it's none of the usual. */
  kept: number | null;
}>();

/** Minutes before the start, null for no ring. */
const before = defineModel<number | null>("before", { required: true });

const now = useNow();
const isPast = computed(() => {
  if (before.value === null) return false;
  if (!isTime(props.time) || props.date === "") return false;

  // Read again each minute.
  const { date, minutes } = now.value;
  const moment = DateTime.fromISO(date).plus({ minutes });

  return isRingPast(props.date, props.time, before.value, moment);
});
</script>

<template>
  <select v-model="before" class="notify-fields" aria-label="Notify">
    <option :value="null">None</option>
    <option
      v-for="option in notifyChoices(kept)"
      :key="option.value"
      :value="option.value"
    >
      {{ option.label }}
    </option>
  </select>
  <p v-if="isPast" class="past">That's already past, so it won't ring</p>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;
@use "@journal/ui-common/mixins" as m;

.notify-fields {
  @include m.pick;
  width: 100%;

  // As a pick box: a ring for a keyboard alone.
  &:focus-visible {
    outline: 2px solid var(--color-accent);
  }

  @media (hover: none) {
    &:focus-visible {
      outline: none;
    }
  }
}
.past {
  @include p.note;
  margin: 0;
}
</style>
