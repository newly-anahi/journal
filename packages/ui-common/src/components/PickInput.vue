<script setup lang="ts">
import { useTemplateRef } from "vue";

// Android's date or time input, unseen over its positioned parent: a tap on it
// opens the picker. Its value is never emptied.
const props = defineProps<{
  type: "date" | "time";
  /** The input's accessible name. */
  label: string;
}>();

const model = defineModel<string>({ required: true });

const input = useTemplateRef("input");

/** Opens the picker, where the browser allows it. */
function open() {
  try {
    input.value?.showPicker();
  } catch {
    // Refused: a tap on the input still opens it.
  }
}

// Cleared in the picker: it takes its value back.
function onInput(event: Event) {
  const box = event.target as HTMLInputElement;
  if (box.value === "") box.value = model.value;
  else model.value = box.value;
}

defineExpose({ open });
</script>

<template>
  <input
    ref="input"
    class="pick-input"
    :type="props.type"
    :value="model"
    :aria-label="props.label"
    @input="onInput"
    @click="open"
  />
</template>

<style scoped lang="scss">
.pick-input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: none;
  font-size: 1rem;
  opacity: 0;
  cursor: pointer;
}
</style>
