<script setup lang="ts">
import { Button } from "@journal/ui-common";

import { useUnsentRecordings } from "../composables/useRecordings";
import { savingClipsLabel, unsavedClipsLabel } from "../unsaved";

// A strip for every entry's failed voice notes, with one retry for all. It stays
// while they are sent again.
const { failed, resending, retryFailed } = useUnsentRecordings();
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
