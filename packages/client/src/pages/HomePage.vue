<script setup lang="ts">
import { Alert, Button } from "@journal/ui-common";
import { DateTime } from "luxon";
import { computed, watch } from "vue";
import { useRouter } from "vue-router";

import { useAction } from "../composables/useAction";
import { useEntries } from "../composables/useEntries";

const router = useRouter();
const { loaded, loadError, loadEntries, findOrCreateEntry } = useEntries();
const { error: openError, attempt } = useAction();

const error = computed(() => loadError.value ?? openError.value);

// "/" is "write today": once the list is known, open today's entry (client
// local date), creating it when the day has none.
function openToday() {
  return attempt(async () => {
    const entry = await findOrCreateEntry(DateTime.now().toISODate());
    await router.replace({ name: "entry", params: { id: entry.id } });
  });
}

// A failed list load retries the load; a successful one opens today.
function retry() {
  return loadError.value === null ? openToday() : loadEntries();
}

watch(
  loaded,
  (isLoaded) => {
    if (isLoaded) openToday();
  },
  { immediate: true },
);
</script>

<template>
  <div class="empty-state">
    <template v-if="error !== null">
      <Alert>{{ error }}</Alert>
      <Button @click="retry">Try again</Button>
    </template>
    <p v-else>Opening today…</p>
  </div>
</template>

<style scoped lang="scss">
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
