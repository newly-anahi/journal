<script setup lang="ts">
import type { SlotState } from "../habitWeek";

// A day or a week of a habit as a shape.
defineProps<{ state: SlotState }>();
</script>

<template>
  <span class="habit-slot" :class="state" />
</template>

<style scoped lang="scss">
.habit-slot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  flex-shrink: 0;
  // Round whatever the row's height: never stretched.
  align-self: center;
  aspect-ratio: 1;
  width: 1rem;
  height: 1rem;
  border: 2px solid var(--color-flower);
  border-radius: 50%;

  &.partial {
    background: linear-gradient(
      to top,
      var(--color-flower) 50%,
      transparent 50%
    );
  }

  &.met {
    background: var(--color-flower);
  }

  &.none {
    border: none;

    &::before {
      content: "";
      width: 0.5rem;
      height: 2px;
      background: var(--color-flower);
      opacity: 0.4;
    }
  }
}
</style>
