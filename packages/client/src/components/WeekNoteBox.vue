<script setup lang="ts">
import { Alert, TextArea } from "@journal/ui-common";

import { useWeekNoteBox, useWeekNotes } from "../composables/useWeekNotes";

// The box of one week's note, autosaved. Disabled until the notes have loaded:
// typing over a note that hasn't loaded would replace it.
// Keyed by week by the parent: the week is read once.
const props = defineProps<{ weekStart: string }>();

const { loaded } = useWeekNotes();
const { text, error, flush } = useWeekNoteBox(props.weekStart);
</script>

<template>
  <div class="week-note-box">
    <TextArea
      v-model="text"
      class="week-note-input"
      aria-label="What to change next week?"
      :disabled="!loaded"
      @blur="flush"
    />
    <Alert v-if="error !== null">{{ error }}</Alert>
  </div>
</template>

<style scoped lang="scss">
.week-note-box {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.week-note-input {
  min-height: 6rem;

  &:disabled {
    opacity: 0.6;
  }
}
</style>
