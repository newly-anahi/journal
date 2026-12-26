<script setup lang="ts">
import { Alert } from "@journal/ui-common";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import type { Entry } from "../api";
import RetryButton from "../components/RetryButton.vue";
import StartDay from "../components/StartDay.vue";
import { useEntries } from "../composables/useEntries";

const route = useRoute();
const router = useRouter();
const { loaded, loadError, loadEntries, findEntry } = useEntries();

// A param is a string, or a string[] on a repeated segment; this app has none.
const date = computed(() => [route.params.date].flat().at(0) ?? "");
const showStart = ref(false);

function openEntry(entry: Entry) {
  return router.replace({ name: "entry", params: { id: entry.id } });
}

// A day with an entry opens it, a day without one shows StartDay. This is
// decided when the list loads or the day changes, not on every list change:
// StartDay lists the entry before it has attached its groups, and neither the
// entry page may open nor StartDay unmount until it has.
watch(
  [loaded, date],
  () => {
    showStart.value = false;
    if (!loaded.value) return;

    const entry = findEntry(date.value);
    if (entry) {
      openEntry(entry);
    } else {
      showStart.value = true;
    }
  },
  { immediate: true },
);
</script>

<template>
  <div class="day-page">
    <div v-if="loadError !== null" class="empty-state">
      <Alert>{{ loadError }}</Alert>
      <RetryButton @click="loadEntries" />
    </div>
    <StartDay
      v-else-if="showStart"
      :key="date"
      :date="date"
      @started="openEntry"
    />
    <p v-else class="empty-state">Opening…</p>
  </div>
</template>

<style scoped lang="scss">
.day-page {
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
  color: var(--color-text-muted);
  font-family: var(--font-sans);
}
</style>
