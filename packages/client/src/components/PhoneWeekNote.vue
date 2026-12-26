<script setup lang="ts">
import { GrowingText, Section } from "@journal/ui-common";

import { useWeekNoteBox, useWeekNotes } from "../composables/useWeekNotes";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhoneSaveStatus from "./PhoneSaveStatus.vue";

// The part with one week's note, autosaved. Disabled until the notes have loaded:
// typing over a note that hasn't loaded would replace it.
// Keyed by week by the parent: the week is read once.
// The slot goes above the box.
const props = defineProps<{ weekStart: string; ready: boolean }>();

const { loaded } = useWeekNotes();
const { text, pending, error, flush } = useWeekNoteBox(props.weekStart);
</script>

<template>
  <Section title="What to change next week" class="phone-week-note">
    <template #link>
      <!-- A set width, so the title never rewraps under a typing finger. -->
      <div class="status">
        <!-- A failure shows under the box, where it moves nothing. -->
        <PhoneSaveStatus
          v-show="error === null"
          :pending="pending"
          :failed="false"
          stored
        />
      </div>
    </template>
    <template v-if="ready">
      <slot />
      <div>
        <GrowingText
          v-model="text"
          plain
          serif
          aria-label="What to change next week"
          placeholder="One thing"
          :disabled="!loaded"
          @blur="flush"
        />
        <PhoneNotSaved v-if="error !== null" @retry="flush" />
      </div>
    </template>
  </Section>
</template>

<style scoped lang="scss">
.status {
  flex-shrink: 0;
  width: 3.5rem;
  padding-bottom: 0.25rem;
}
</style>
