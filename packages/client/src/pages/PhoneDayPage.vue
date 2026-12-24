<script setup lang="ts">
import { Alert, Button } from "@journal/ui-common";
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";

import PhoneDayEntry from "../components/PhoneDayEntry.vue";
import StartDay from "../components/StartDay.vue";
import { useDateParam } from "../composables/useDateParam";
import { useEntries } from "../composables/useEntries";
import { useQuietReturn } from "../composables/useQuietReturn";

// Parent of the day-scoped tabs. Journal and Questions need the day's entry: a
// day without one shows StartDay there. Todos and Bucket list link to the day
// by date only, so they show with or without an entry.
const { loaded, loadError, loadEntries, findEntry } = useEntries();
const date = useDateParam();
const { quiet } = useQuietReturn();
const route = useRoute();
const needsEntry = computed(() => route.meta.needsEntry === true);
const showStart = ref(false);
const entry = computed(() => findEntry(date.value));

// Decided when the list loads, the day changes or the quiet screen ends (it may
// have created the entry), not on every list change:
// StartDay lists the entry before it has attached its groups, and it must stay
// mounted until it has.
watch(
  [loaded, date, needsEntry, quiet],
  () => {
    showStart.value =
      needsEntry.value && loaded.value && findEntry(date.value) === undefined;
  },
  { immediate: true },
);
</script>

<template>
  <div class="phone-day">
    <RouterView v-if="!needsEntry" />
    <div v-else-if="loadError !== null" class="empty-state">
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
