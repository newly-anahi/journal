<script setup lang="ts">
import { Alert, Button } from "@journal/ui-common";
import { computed, ref, watch } from "vue";

import PhoneDayEntry from "../components/PhoneDayEntry.vue";
import StartDay from "../components/StartDay.vue";
import { useDateParam } from "../composables/useDateParam";
import { useEntries } from "../composables/useEntries";

// Parent of the day-scoped tabs: a day without an entry shows StartDay on
// whichever tab is open, a day with one shows the tab.
const { loaded, loadError, loadEntries, findEntry } = useEntries();
const date = useDateParam();
const showStart = ref(false);
const entry = computed(() => findEntry(date.value));

// Decided when the list loads or the day changes, not on every list change:
// StartDay lists the entry before it has attached its groups, and it must stay
// mounted until it has.
watch(
  [loaded, date],
  () => {
    showStart.value = loaded.value && findEntry(date.value) === undefined;
  },
  { immediate: true },
);
</script>

<template>
  <div class="phone-day">
    <div v-if="loadError !== null" class="empty-state">
      <Alert>{{ loadError }}</Alert>
      <Button @click="loadEntries">Try again</Button>
    </div>
    <StartDay
      v-else-if="showStart"
      :key="date"
      :date="date"
      @started="showStart = false"
    />
    <PhoneDayEntry v-else-if="entry" :key="entry.id" :entry="entry" />
    <p v-else class="empty-state">Opening…</p>
  </div>
</template>

<style scoped lang="scss">
.phone-day {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}
.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  align-items: center;
  justify-content: center;
  margin: 0;
  color: var(--color-text-muted);
  font-family: var(--font-sans);
}
</style>
