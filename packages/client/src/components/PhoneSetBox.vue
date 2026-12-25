<script setup lang="ts">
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

function onInput(event: Event) {
  typed.value = oneLine((event.target as HTMLTextAreaElement).value);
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
    <textarea
      class="box"
      :class="{ heading }"
      rows="1"
      enterkeyhint="done"
      :value="typed"
      :aria-label="label"
      @focus="onFocus"
      @input="onInput"
      @blur="leave"
      @keydown.enter.prevent="onEnter"
    />
    <PhoneNotSaved
      v-if="drafts.errorOf(id) !== null"
      @retry="drafts.flush(id)"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-set-box {
  min-width: 0;
}
.box {
  @include p.box;

  &.heading {
    font-family: var(--font-serif);
    font-size: 1.25rem;
    font-weight: 600;
  }
}
</style>
