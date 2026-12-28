<script setup lang="ts">
import { useTemplateRef } from "vue";

import PickInput from "./PickInput.vue";

// A date or time in words, a tap on which opens its picker.
const props = defineProps<{
  type: "date" | "time";
  /** The value as it's read. */
  words: string;
  /** The input's accessible name. */
  label: string;
}>();

const model = defineModel<string>({ required: true });

const input = useTemplateRef("input");

defineExpose({ open: () => input.value?.open() });
</script>

<template>
  <span class="pick-box">
    <span aria-hidden="true">{{ props.words }}</span>
    <PickInput
      ref="input"
      v-model="model"
      :type="props.type"
      :label="props.label"
    />
  </span>
</template>

<style scoped lang="scss">
@use "../styles/mixins" as m;

.pick-box {
  @include m.pick;
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  white-space: nowrap;

  &:has(input:disabled) {
    opacity: 0.6;
  }

  // A touch screen needs no ring, and a tap would leave one.
  @media (hover: hover) {
    &:has(input:focus-visible) {
      outline: 2px solid var(--color-accent);
    }
  }
}
</style>
