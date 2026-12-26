<script setup lang="ts">
import { computed } from "vue";

import { useLongPress } from "../composables/useLongPress";
import { formatDisplayDate } from "../dates";
import RoseIcon from "./RoseIcon.vue";

// One day of the month grid, as a button. A rose marks a favorite day, else a
// petal a written one; an outline marks today. Held, a day asks to be marked.
const props = defineProps<{
  date: string;
  written: boolean;
  favorite: boolean;
  today: boolean;
  muted?: boolean;
}>();

const emit = defineEmits<{ press: []; hold: [] }>();

const longPress = useLongPress({
  hold: () => emit("hold"),
  press: () => emit("press"),
});

const dayOfMonth = computed(() => Number(props.date.slice(-2)));

const label = computed(() => {
  const entry = props.written ? ", has a page" : "";

  const favorite = props.favorite ? ", favorite" : "";

  return `${formatDisplayDate(props.date)}${entry}${favorite}`;
});
</script>

<template>
  <button
    type="button"
    class="day"
    :class="{ muted, today }"
    :aria-label="label"
    @pointerdown="longPress.onPointerDown"
    @pointermove="longPress.onPointerMove"
    @pointerup="longPress.onPointerUp"
    @pointercancel="longPress.onPointerCancel"
    @click="longPress.onClick"
  >
    <span>{{ dayOfMonth }}</span>
    <span class="under">
      <RoseIcon v-if="favorite" name="rose" :size="12" class="favorite" />
      <RoseIcon v-else-if="written" name="petal" :size="8" />
    </span>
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

  // A day that opens is coloured as a link.
  &:enabled {
    color: var(--color-accent-strong);
  }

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
// The petal's and the rose's place, so the number stays put.
.under {
  display: flex;
  align-items: center;
  height: 12px;
  color: var(--color-text-muted);
}
.favorite {
  color: var(--color-special);
}
</style>
