<script setup lang="ts">
import { computed } from "vue";

import { moodLabel, type MoodLevel } from "../mood";

// One day as a button, on the month grid and the week row. A dot marks a written
// day, an outline today, a filled cell the shown day, a tint its mood. On the
// filled cell the mood is a small bar. A muted day has no tint.
// Attrs (the click listener) fall through to the button.
const props = defineProps<{
  date: string;
  written: boolean;
  today: boolean;
  shown: boolean;
  muted?: boolean;
  mood?: MoodLevel;
  // A letter above the day number, where no weekday header sits over the cell.
  weekday?: string;
}>();

const dayOfMonth = computed(() => Number(props.date.slice(-2)));

const moodClass = computed(() => {
  if (props.muted || props.mood === undefined) return undefined;
  return `mood level-${props.mood}`;
});

const label = computed(() => {
  const entry = props.written ? ", has an entry" : "";
  const mood =
    props.mood === undefined ? "" : `, mood: ${moodLabel(props.mood)}`;

  return `${props.date}${entry}${mood}`;
});
</script>

<template>
  <button
    type="button"
    class="day"
    :class="[moodClass, { muted, today, shown }]"
    :aria-label="label"
  >
    <span v-if="weekday" class="weekday">{{ weekday }}</span>
    <span>{{ dayOfMonth }}</span>
    <span class="dot" :class="{ visible: written }" />
  </button>
</template>

<style scoped lang="scss">
.day {
  position: relative;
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

  // The accent outline fades into the tints.
  &.today.mood:not(.shown) {
    border: 2px solid var(--color-text);
  }

  &.shown {
    background: var(--color-accent);
    color: var(--color-accent-ink);
  }
}
@for $level from 1 through 5 {
  .day.level-#{$level}:not(.shown) {
    background: var(--color-mood-#{$level});
  }

  // The shown day keeps its accent fill.
  .day.shown.level-#{$level}::after {
    background: var(--color-mood-#{$level});
  }
}
.day.shown.mood::after {
  content: "";
  position: absolute;
  top: 3px;
  width: 16px;
  height: 4px;
  border: 1px solid var(--color-accent-ink);
  border-radius: 2px;
}
// Clears the mood bar at the top of the cell.
.weekday {
  margin-top: 0.5rem;
  font-size: 0.7rem;
}
.dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  visibility: hidden;

  &.visible {
    visibility: visible;
  }
}
</style>
