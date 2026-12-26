<script setup lang="ts">
import { ref } from "vue";

import AskDialog from "./AskDialog.vue";

withDefaults(
  defineProps<{
    title?: string;
    message?: string;
    confirmLabel?: string;
    variant?: "default" | "accent" | "danger";
  }>(),
  {
    title: "Are you sure?",
    message: "",
    confirmLabel: "Confirm",
    variant: "default",
  },
);

const open = ref(false);
const triggerEl = ref<HTMLElement | null>(null);

// The first click on the slotted element is intercepted (capture phase, so
// it never reaches the slot's own listener) and opens the modal instead.
// Only a confirmed click gets synthetically replayed on the button pressed, so
// it keeps whatever @click handler it was written with.
let bypass = false;
let pressed: HTMLElement | null = null;

function onTriggerClick(e: MouseEvent) {
  if (bypass) {
    bypass = false;
    return;
  }
  e.stopPropagation();
  e.preventDefault();
  pressed = (e.target as Element).closest("button");
  open.value = true;
}

function confirm() {
  open.value = false;
  bypass = true;
  const first = triggerEl.value?.firstElementChild as HTMLElement | null;
  (pressed ?? first)?.click();
}
</script>

<template>
  <span ref="triggerEl" class="confirm-trigger" @click.capture="onTriggerClick">
    <slot />
  </span>
  <AskDialog
    v-model="open"
    :title="title"
    :message="message"
    :confirm-label="confirmLabel"
    :variant="variant"
    @confirm="confirm"
  />
</template>

<style scoped lang="scss">
.confirm-trigger {
  display: contents;
}
</style>
