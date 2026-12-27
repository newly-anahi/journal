<script setup lang="ts">
import { computed } from "vue";

import { countFiles, useUnsent } from "../composables/useUploads";
import { hasFailedDrafts, retryFailedDrafts } from "../drafts";
import { savingFilesLabel, unsavedFilesLabel, unsavedLabel } from "../unsaved";
import RetryButton from "./RetryButton.vue";
import UnsentFileItem from "./UnsentFileItem.vue";

// A strip for every entry's failed voice notes and photos, with one retry for
// all. It stays while they are sent again. One whose page or question is gone
// has its own line: no other screen may show it.
const { failed, resending, gone, retryFailed, sendUpload, discardUnsent } =
  useUnsent();
// Those with a line of their own aren't counted twice.
const others = computed(() => failed.value.filter((item) => !item.gone));
const sendingAgain = computed(() =>
  resending.value.filter((item) => !item.gone),
);

// The same for text and changes, whatever screen they came from. Only failures.
const failure = computed(() =>
  unsavedLabel(hasFailedDrafts("text"), hasFailedDrafts("changes")),
);
</script>

<template>
  <div v-if="others.length + sendingAgain.length > 0" class="unsent-files">
    <template v-if="others.length > 0">
      <p class="label" role="status">
        {{ unsavedFilesLabel(countFiles(others)) }}
      </p>
      <RetryButton @click="retryFailed" />
    </template>
    <p v-else class="label" role="status">
      {{ savingFilesLabel(countFiles(sendingAgain)) }}
    </p>
  </div>
  <div v-for="item in gone" :key="item.id" class="unsent-files">
    <UnsentFileItem
      class="item"
      :item="item"
      @retry="sendUpload(item)"
      @discard="discardUnsent(item.id)"
    />
  </div>
  <div v-if="failure !== undefined" class="unsent-files">
    <p class="label" role="status">{{ failure }}</p>
    <RetryButton @click="retryFailedDrafts" />
  </div>
</template>

<style scoped lang="scss">
.unsent-files {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem;
  border-bottom: 1px solid var(--color-border);
  font-family: var(--font-sans);
}
.item {
  flex: 1;
  min-width: 0;
}
.label {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text);
}
</style>
