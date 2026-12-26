<script setup lang="ts">
import { GrowingText } from "@journal/ui-common";
import { computed, onBeforeUnmount, ref, watch } from "vue";

import type { Drafts } from "../drafts";
import { oneLine, textToRestore } from "../setBox";
import PhoneNotSaved from "./PhoneNotSaved.vue";

// One saved text of a set, saving as you type. Left blank, it gets back what it had.
const props = defineProps<{
  drafts: Drafts<string>;
  id: string;
  stored: string;
  label: string;
  heading?: boolean;
}>();

const current = computed(() => props.drafts.get(props.id) ?? props.stored);
// While tapped, a save or a load doesn't change what's in the box.
const typed = ref(current.value);
// The text at the tap, undefined while not tapped.
let atTap: string | undefined;

watch(current, (text) => {
  if (atTap === undefined) typed.value = text;
});

function onFocus() {
  atTap = current.value;
}

function onInput(next: string) {
  typed.value = oneLine(next);
  if (typed.value.trim() !== "") {
    props.drafts.schedule(props.id, typed.value);
  }
}

function restore() {
  if (atTap === undefined) return;

  const text = textToRestore({
    typed: typed.value,
    atTap,
    current: current.value,
  });
  if (text !== undefined) props.drafts.schedule(props.id, text);
}

function leave() {
  restore();
  atTap = undefined;
  typed.value = current.value;
  return props.drafts.flush(props.id);
}

function onEnter(event: Event) {
  (event.target as HTMLTextAreaElement).blur();
}

// Android can end a hidden app with the box still tapped.
function saveWhenHidden() {
  if (document.visibilityState !== "hidden" || atTap === undefined) return;

  restore();
  props.drafts.flush(props.id);
}

document.addEventListener("visibilitychange", saveWhenHidden);
onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", saveWhenHidden);
  // Removing a tapped box may send no blur.
  if (atTap !== undefined) leave();
});
</script>

<template>
  <div class="phone-set-box">
    <div class="line">
      <GrowingText
        :model-value="typed"
        class="box"
        :class="{ heading }"
        :serif="heading"
        enterkeyhint="done"
        :aria-label="label"
        @update:model-value="onInput"
        @focus="onFocus"
        @blur="leave"
        @keydown.enter.prevent="onEnter"
      />
      <slot name="end" />
    </div>
    <PhoneNotSaved
      v-if="drafts.errorOf(id) !== null"
      @retry="drafts.flush(id)"
    />
  </div>
</template>

<style scoped lang="scss">
.phone-set-box {
  min-width: 0;
}
.line {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.box {
  flex: 1;
}
.phone-set-box textarea.heading {
  font-size: 1.25rem;
  font-weight: 600;
}
</style>
