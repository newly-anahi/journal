<script setup lang="ts">
import { computed } from "vue";

import EntryBodyEditor from "../components/EntryBodyEditor.vue";
import { useDateParam } from "../composables/useDateParam";
import { useEntries } from "../composables/useEntries";
import { onThisDay } from "../onThisDay";

// PhoneDayPage only mounts this for a day that has an entry.
const { entries, findEntry } = useEntries();
const date = useDateParam();
const entry = computed(() => findEntry(date.value));
const pastDays = computed(() => {
  const entryDates = entries.value.map((e) => e.entry_date);
  return onThisDay(entryDates, date.value);
});
</script>

<template>
  <div class="phone-journal">
    <nav
      v-if="pastDays.length > 0"
      class="on-this-day"
      aria-label="On this day"
    >
      <span>On this day:</span>
      <template v-for="(past, index) in pastDays" :key="past.date">
        <span v-if="index > 0" aria-hidden="true">·</span>
        <RouterLink
          class="past-day"
          :to="{ name: 'phone-entry', params: { date: past.date } }"
        >
          {{ past.label }}
        </RouterLink>
      </template>
    </nav>
    <EntryBodyEditor v-if="entry" :entry="entry" class="editor" body-only />
  </div>
</template>

<style scoped lang="scss">
.phone-journal {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}
// One line whatever the count: many matches scroll sideways.
.on-this-day {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
  padding: 0 1rem;
  overflow-x: auto;
  white-space: nowrap;
  font-size: 0.8125rem;
  color: var(--color-text-muted);
}
.past-day {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--color-accent-strong);
}
// Takes the height the line leaves, not all of it.
.editor {
  flex: 1;
  min-height: 0;
}
</style>
