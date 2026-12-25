<script setup lang="ts">
import { useWeekNoteBox, useWeekNotes } from "../composables/useWeekNotes";
import PhoneSaveStatus from "./PhoneSaveStatus.vue";

// The box of one week's note, autosaved. Disabled until the notes have loaded:
// typing over a note that hasn't loaded would replace it.
// Keyed by week by the parent: the week is read once.
const props = defineProps<{ weekStart: string }>();

const { loaded } = useWeekNotes();
const { text, pending, error, flush } = useWeekNoteBox(props.weekStart);
</script>

<template>
  <div class="phone-week-note">
    <textarea
      v-model="text"
      class="note-box"
      aria-label="What to change next week"
      placeholder="One thing"
      :disabled="!loaded"
      @blur="flush"
    />
    <PhoneSaveStatus
      :pending="pending"
      :failed="error !== null"
      stored
      @retry="flush"
    />
  </div>
</template>

<style scoped lang="scss">
.note-box {
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-height: 3rem;
  padding: 0.75rem 0;
  border: none;
  border-bottom: 1px solid var(--color-border-soft);
  background: none;
  color: var(--color-text);
  font-family: var(--font-serif);
  font-size: 1.0625rem;
  line-height: 1.5;
  resize: none;
  field-sizing: content;

  &:disabled {
    opacity: 0.6;
  }
}
</style>
