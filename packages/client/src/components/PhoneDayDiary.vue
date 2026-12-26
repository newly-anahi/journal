<script setup lang="ts">
import { GrowingText } from "@journal/ui-common";
import { computed, useTemplateRef } from "vue";

import { useDraft } from "../composables/useDraft";
import { useEntries } from "../composables/useEntries";
import { dayDrafts, diaryStrip, typeDayText } from "../dayText";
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

function onInput(typed: string) {
  typeDayText(props.date, typed, entry.value?.body);
}

const notes = useTemplateRef("notes");

async function stopRecording() {
  await notes.value?.stopRecording();
}

defineExpose({ stopRecording });
</script>

<template>
  <div class="phone-day-diary">
    <GrowingText
      plain
      serif
      class="page"
      :model-value="text"
      aria-label="Diary"
      placeholder="Tell me about your day..."
      @update:model-value="onInput"
      @blur="flush"
    />
    <PhoneSaveStatus
      class="status"
      :pending="dayDrafts.get(date) !== undefined"
      :failed="error !== null"
      :stored="entry !== undefined"
      @retry="flush"
    />
    <PhoneVoiceNotes
      ref="notes"
      :strip="strip"
      :response-id="null"
      :shown="shown"
    />
  </div>
</template>

<style scoped lang="scss">
.phone-day-diary textarea.page {
  min-height: 6rem;
  border-bottom: 1px solid var(--color-border-soft);
}
.status {
  min-height: 1.75rem;
}
</style>
