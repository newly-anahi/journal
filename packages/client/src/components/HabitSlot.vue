<script setup lang="ts">
import { computed } from "vue";

import type { SlotState } from "../habitWeek";
import RoseIcon from "./RoseIcon.vue";

const DRAWN = {
  met: "bloom",
  partial: "bud",
  empty: "seed",
  coming: undefined,
  none: undefined,
} as const;

// A day or a week of a habit as a drawing, a dash where none was asked.
// A day to come is an empty place.
const props = defineProps<{ state: SlotState }>();

const drawn = computed(() => DRAWN[props.state]);
</script>

<template>
  <span class="habit-slot" :class="state">
    <RoseIcon v-if="drawn" :name="drawn" :size="18" />
  </span>
</template>

<style scoped lang="scss">
.habit-slot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  flex-shrink: 0;
  width: 1.125rem;
  height: 1.125rem;
  color: var(--color-flower);

  &.met {
    color: var(--color-special);
  }

  &.none::before {
    content: "";
    width: 0.5rem;
    height: 2px;
    background: currentColor;
  }
}
</style>
