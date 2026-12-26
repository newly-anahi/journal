<script setup lang="ts">
import { GrowingText } from "@journal/ui-common";
import { computed, onBeforeUnmount, useTemplateRef } from "vue";

import { entryDrafts, useEntries } from "../composables/useEntries";
import { newNameDrafts, shownDayName, typeDayName } from "../dayName";
import { oneLine } from "../oneLine";
import PhoneNotSaved from "./PhoneNotSaved.vue";

// The day's one-line name. Keyed by date by the parent: the date is read once.
const props = defineProps<{ date: string }>();

const { loaded, findEntry } = useEntries();
const box = useTemplateRef("box");

const entryId = computed(() => findEntry(props.date)?.id);
const failed = computed(() => {
  if (newNameDrafts.errorOf(props.date) !== null) return true;

  const id = entryId.value;
  return id !== undefined && entryDrafts.errorOf(id) !== null;
});

function flush() {
  newNameDrafts.flush(props.date);
  if (entryId.value !== undefined) entryDrafts.flush(entryId.value);
}

// What an earlier box left unsaved goes out now.
flush();
onBeforeUnmount(flush);
</script>

<template>
  <div class="phone-day-name">
    <!-- Not before the list loads: an empty box would hide a stored name. -->
    <GrowingText
      ref="box"
      plain
      serif
      class="name"
      :model-value="shownDayName(date)"
      :readonly="!loaded"
      enterkeyhint="done"
      aria-label="Name of the day"
      placeholder="Name this day"
      @update:model-value="typeDayName(date, oneLine($event))"
      @keydown.enter.prevent="box?.blur()"
      @blur="flush"
    />
    <PhoneNotSaved v-if="failed" message="Name not saved." @retry="flush" />
  </div>
</template>

<style scoped lang="scss">
.phone-day-name textarea.name {
  width: 100%;
  min-height: 44px;
  padding-inline: 0.25rem;

  &::placeholder {
    color: var(--color-text-muted);
  }
}
</style>
