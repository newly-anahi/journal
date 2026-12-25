<script setup lang="ts">
import { computed } from "vue";

import { formatDisplayDate } from "../dates";

// One day of the month grid, as a button. A dot marks a written day, an outline
// today. Attrs (the click listener) fall through to the button.
const props = defineProps<{
  date: string;
  written: boolean;
  today: boolean;
  muted?: boolean;
}>();

const dayOfMonth = computed(() => Number(props.date.slice(-2)));

const label = computed(() => {
  const entry = props.written ? ", has an entry" : "";

  return `${formatDisplayDate(props.date)}${entry}`;
});
</script>

<template>
  <button
    type="button"
    class="day"
    :class="{ muted, today }"
    :aria-label="label"
  >
    <span>{{ dayOfMonth }}</span>
    <span class="dot" :class="{ visible: written }" />
  </button>
</template>

<style scoped lang="scss">
.day {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.125rem;
  min-height: 44px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: none;
  color: var(--color-text);
  font: inherit;
  font-family: var(--font-sans);
  font-size: 0.875rem;
  cursor: pointer;

  &.muted {
    color: var(--color-text-muted);
  }

  &:disabled {
    opacity: 0.35;
    cursor: default;
  }

  &.today {
    border-color: var(--color-accent);
  }
}
.dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--color-accent-strong);
  visibility: hidden;

  &.visible {
    visibility: visible;
  }
}
</style>
