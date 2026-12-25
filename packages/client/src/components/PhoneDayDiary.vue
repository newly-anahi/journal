<script setup lang="ts">
import { computed } from "vue";

import { useDraft } from "../composables/useDraft";
import { entryDrafts, useEntries } from "../composables/useEntries";
import { dayDrafts, diaryStrip, typeDayText } from "../dayText";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhoneSaveStatus from "./PhoneSaveStatus.vue";
import PhoneVoiceNotes from "./PhoneVoiceNotes.vue";

// The day's one diary box and its clips. Mounted once the entries list loaded.
// Keyed by date by the parent: the date is read once.
const props = defineProps<{ date: string; shown: boolean }>();

const { findEntry } = useEntries();
const { error, flush } = useDraft(dayDrafts, props.date);
const strip = diaryStrip(props.date);

const entry = computed(() => findEntry(props.date));
const text = computed(
  () => dayDrafts.get(props.date) ?? entry.value?.body ?? "",
);

function onInput(event: Event) {
  const typed = (event.target as HTMLTextAreaElement).value;
  typeDayText(props.date, typed, entry.value?.body);
}
</script>

<template>
  <div class="phone-day-diary">
    <textarea
      class="page"
      :value="text"
      aria-label="Diary"
      placeholder="Tell me about your day..."
      @input="onInput"
      @blur="flush"
    />
    <PhoneSaveStatus
      :pending="dayDrafts.get(date) !== undefined"
      :failed="error !== null"
      :stored="entry !== undefined"
      @retry="flush"
    />
    <!-- A rename that failed after its dialog closed. -->
    <PhoneNotSaved
      v-if="entry && entryDrafts.errorOf(entry.id) !== null"
      message="Name not saved."
      @retry="entryDrafts.flush(entry.id)"
    />
    <PhoneVoiceNotes :strip="strip" :response-id="null" :shown="shown" />
  </div>
</template>

<style scoped lang="scss">
.page {
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-height: 6rem;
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
}
</style>
