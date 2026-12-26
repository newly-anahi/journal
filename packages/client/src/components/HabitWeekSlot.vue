<script setup lang="ts">
import type { WeekState } from "../habitWeek";

// One week of a habit as a shape.
defineProps<{ state: WeekState }>();
</script>

<template>
  <span class="habit-week-slot" :class="state" />
</template>

<style scoped lang="scss">
.habit-week-slot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  flex-shrink: 0;
  width: 1rem;
  height: 1rem;
  border: 2px solid var(--color-accent);
  border-radius: 50%;

  &.partial {
    background: linear-gradient(
      to top,
      var(--color-accent) 50%,
      transparent 50%
    );
  }

  &.met {
    background: var(--color-accent);
  }

  &.none {
    border: none;

    &::before {
      content: "";
      width: 0.5rem;
      height: 2px;
      background: var(--color-accent);
      opacity: 0.4;
    }
  }
}
</style>
