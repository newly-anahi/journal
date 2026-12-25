<script setup lang="ts">
import { Button } from "@journal/ui-common";
import { computed } from "vue";

import { useUnsentRecordings } from "../composables/useRecordings";
import { hasFailedDrafts, retryFailedDrafts } from "../drafts";
import { savingClipsLabel, unsavedClipsLabel, unsavedLabel } from "../unsaved";

// A strip for every entry's failed voice notes, with one retry for all. It stays
// while they are sent again.
const { failed, resending, retryFailed } = useUnsentRecordings();

// The same for text and changes, whatever screen they came from. Only failures.
const failure = computed(() =>
  unsavedLabel(hasFailedDrafts("text"), hasFailedDrafts("changes")),
);
</script>

<template>
  <div v-if="failed.length + resending.length > 0" class="unsent-recordings">
    <template v-if="failed.length > 0">
      <p class="label" role="status">{{ unsavedClipsLabel(failed.length) }}</p>
      <Button @click="retryFailed">Try again</Button>
    </template>
    <p v-else class="label" role="status">
      {{ savingClipsLabel(resending.length) }}
    </p>
  </div>
  <div v-if="failure !== undefined" class="unsent-recordings">
    <p class="label" role="status">{{ failure }}</p>
    <Button @click="retryFailedDrafts">Try again</Button>
  </div>
</template>

<style scoped lang="scss">
.unsent-recordings {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem;
  border-bottom: 1px solid var(--color-border);
  font-family: var(--font-sans);
}
.label {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text);
}
</style>
