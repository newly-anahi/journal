<script setup lang="ts">
import { Button } from "@journal/ui-common";

import { useUnsentRecordings } from "../composables/useRecordings";
import { unsavedClipsLabel } from "../unsaved";

// A strip for every entry's failed voice notes, with one retry for all.
const { failed, retryFailed } = useUnsentRecordings();
</script>

<template>
  <div v-if="failed.length > 0" class="unsent-recordings">
    <p class="label" role="status">{{ unsavedClipsLabel(failed.length) }}</p>
    <Button @click="retryFailed">Try again</Button>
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
