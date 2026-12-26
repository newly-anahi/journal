<script setup lang="ts">
import { computed } from "vue";

import type { SlotState } from "../habitWeek";
import RoseIcon from "./RoseIcon.vue";

const DRAWN = {
  met: "bloom",
  partial: "bud",
  empty: "seed",
  coming: "seed",
} as const;

// A day or a week of a habit as a drawing, a dash where none was asked.
const props = defineProps<{ state: SlotState }>();

const drawn = computed(() =>
  props.state === "none" ? undefined : DRAWN[props.state],
);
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
  color: var(--color-text-muted);

  &.met {
    color: var(--color-special);
  }

  // Still 3:1 against a card.
  &.coming {
    opacity: 0.75;
  }

  &.none::before {
    content: "";
    width: 0.5rem;
    height: 2px;
    background: currentColor;
  }
}
</style>
