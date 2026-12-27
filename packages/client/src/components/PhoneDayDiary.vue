<script setup lang="ts">
import { AddRow, GrowingText } from "@journal/ui-common";
import { computed, useTemplateRef } from "vue";

import { useEntries } from "../composables/useEntries";
import { useTextBox } from "../composables/useTextBox";
import { dayDrafts, diaryStrip, typeDayText } from "../dayText";
import PhoneDayPhotos from "./PhoneDayPhotos.vue";
import PhoneSaveStatus from "./PhoneSaveStatus.vue";
import PhoneVoiceNotes from "./PhoneVoiceNotes.vue";

// The day's diary box, clips and photos. Mounted once the entries list loaded.
// Keyed by date by the parent: the date is read once.
const props = defineProps<{ date: string; shown: boolean }>();

const { findEntry } = useEntries();
const entry = computed(() => findEntry(props.date));
const { text, pending, error, flush } = useTextBox(
  dayDrafts,
  props.date,
  () => entry.value?.body,
  typeDayText,
);
const strip = diaryStrip(props.date);

const photos = useTemplateRef("photos");
</script>

<template>
  <div class="phone-day-diary">
    <GrowingText
      v-model="text"
      plain
      serif
      class="page"
      aria-label="Diary"
      placeholder="Tell me about your day..."
      @blur="flush"
    />
    <PhoneSaveStatus
      class="status"
      :pending="pending"
      :failed="error !== null"
      :stored="entry !== undefined"
      @retry="flush"
    />
    <PhoneVoiceNotes :strip="strip" :response-id="null" :shown="shown">
      <PhoneDayPhotos ref="photos" :date="date" />
      <template #beside>
        <AddRow label="Add photos" @add="photos?.pick()" />
      </template>
    </PhoneVoiceNotes>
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
// Centered in its half, as Record is in the other.
.add-row {
  justify-content: center;
}
</style>
