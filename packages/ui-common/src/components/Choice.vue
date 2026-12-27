<script setup lang="ts" generic="T extends string | number | undefined">
import { type Component, useId } from "vue";

import Icon from "./Icon.vue";

// Pick one of a few, in equal parts.
defineProps<{
  options: { value: T; label: string; icon?: Component }[];
  /** The group's accessible name. */
  label: string;
  /** How many on a row, all on one when not told. */
  columns?: number;
}>();

const model = defineModel<T>({ required: true });

const name = useId();
</script>

<template>
  <div
    class="choice"
    :class="{
      icons: options.some((option) => option.icon !== undefined),
      rows: columns !== undefined,
    }"
    :style="{ '--choice-columns': columns }"
    role="radiogroup"
    :aria-label="label"
  >
    <label v-for="option in options" :key="option.label" class="option">
      <input
        type="radio"
        :name="name"
        :checked="model === option.value"
        @change="model = option.value"
      />
      <Icon v-if="option.icon" :icon="option.icon" :size="20" />
      <span>{{ option.label }}</span>
    </label>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/responsive" as r;

.choice {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  border: 1px solid var(--color-border-soft);
  border-radius: 999px;
  background: var(--color-surface-raised);
  color: var(--color-text);

  &.icons {
    border-radius: 14px;
  }

  &.rows {
    grid-auto-flow: row;
    grid-template-columns: repeat(var(--choice-columns), minmax(0, 1fr));
    border-radius: 14px;
  }
}
.option {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.125rem;
  min-height: r.$touch-target;
  padding: 0.25rem 0.125rem;
  border-radius: inherit;
  font-size: 0.8125rem;
  text-align: center;
  overflow-wrap: anywhere;
  cursor: pointer;

  &:has(input:checked) {
    background: var(--color-accent);
    color: var(--color-accent-ink);
    font-weight: 600;
  }

  &:has(input:focus-visible) {
    outline: 2px solid var(--color-accent-strong);
    outline-offset: 1px;
  }
}
// Hidden to the eye, not to the keyboard or a screen reader.
input {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  opacity: 0;
}
</style>
