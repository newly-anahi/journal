<script setup lang="ts">
import { Alert, useIsPhone } from "@journal/ui-common";
import { computed } from "vue";
import { useRouter } from "vue-router";

import EntryDetail from "../components/EntryDetail.vue";
import RetryButton from "../components/RetryButton.vue";
import { useEntries } from "../composables/useEntries";
import { useEntryIdParam } from "../composables/useEntryIdParam";

const router = useRouter();
const { entries, loaded, loadError, loadEntries } = useEntries();
const isPhone = useIsPhone();
const entryId = useEntryIdParam();

const entry = computed(
  () => entries.value.find((e) => e.id === entryId.value) ?? null,
);

// The editor already removed the entry from the list.
function handleDeleted() {
  // A phone returns to the list; the desktop opens the next entry beside it.
  const next = isPhone.value ? undefined : entries.value.at(0);
  router.push(
    next ? { name: "entry", params: { id: next.id } } : { name: "entries" },
  );
}
</script>

<template>
  <div class="entry-page">
    <EntryDetail
      v-if="entry"
      :key="entry.id"
      :entry="entry"
      @deleted="handleDeleted"
    />
    <div v-else-if="loadError !== null" class="empty-state">
      <Alert>{{ loadError }}</Alert>
      <RetryButton @click="loadEntries" />
    </div>
    <div v-else class="empty-state">
      <p>{{ loaded ? "Entry not found." : "Loading…" }}</p>
    </div>
  </div>
</template>

<style scoped lang="scss">
.entry-page {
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
