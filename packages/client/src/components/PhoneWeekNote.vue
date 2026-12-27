<script setup lang="ts">
import { GrowingText, Section } from "@journal/ui-common";

import { useWeekNoteBox, useWeekNotes } from "../composables/useWeekNotes";
import PhoneSaveStatus from "./PhoneSaveStatus.vue";

// The part with one week's note, autosaved. Disabled until the week's notes have
// loaded: typing over one that hasn't loaded would replace it.
// Keyed by week by the parent: the week is read once.
// The slot goes above the box.
const props = defineProps<{ weekStart: string; ready: boolean }>();

const { loaded } = useWeekNotes();
const { text, pending, error, flush } = useWeekNoteBox(props.weekStart);
</script>

<template>
  <div class="phone-week-note">
    <Section title="What to change next week">
      <template v-if="ready">
        <slot />
        <GrowingText
          v-model="text"
          plain
          serif
          aria-label="What to change next week"
          placeholder="One thing"
          :disabled="!loaded"
          @blur="flush"
        />
      </template>
    </Section>
    <!-- Its line is kept under the card, so nothing moves while typing. -->
    <PhoneSaveStatus
      v-if="ready"
      class="status"
      :pending="pending"
      :failed="error !== null"
      stored
      @retry="flush"
    />
  </div>
</template>

<style scoped lang="scss">
.status {
  min-height: 1.75rem;
}
</style>
