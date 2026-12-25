<script setup lang="ts">
import { Button } from "@journal/ui-common";
import { computed } from "vue";

import { useUnsentRecordings } from "../composables/useRecordings";
import { hasFailedDrafts, retryFailedDrafts } from "../drafts";
import { savingClipsLabel, unsavedClipsLabel, unsavedLabel } from "../unsaved";
import UnsentRecordingItem from "./UnsentRecordingItem.vue";

// A strip for every entry's failed voice notes, with one retry for all. It stays
// while they are sent again. A clip whose page or question is gone has its own
// line: no other screen may show it.
const { failed, resending, gone, retryFailed, sendRecording, discardUnsent } =
  useUnsentRecordings();
// Those with a line of their own aren't counted twice.
const others = computed(() => failed.value.filter((clip) => !clip.gone));
const sendingAgain = computed(() =>
  resending.value.filter((clip) => !clip.gone),
);

// The same for text and changes, whatever screen they came from. Only failures.
const failure = computed(() =>
  unsavedLabel(hasFailedDrafts("text"), hasFailedDrafts("changes")),
);
</script>

<template>
  <div v-if="others.length + sendingAgain.length > 0" class="unsent-recordings">
    <template v-if="others.length > 0">
      <p class="label" role="status">{{ unsavedClipsLabel(others.length) }}</p>
      <Button @click="retryFailed">Try again</Button>
    </template>
    <p v-else class="label" role="status">
      {{ savingClipsLabel(sendingAgain.length) }}
    </p>
  </div>
  <div v-for="clip in gone" :key="clip.id" class="unsent-recordings">
    <UnsentRecordingItem
      class="clip"
      :clip="clip"
      @retry="sendRecording(clip)"
      @discard="discardUnsent(clip.id)"
    />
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
.clip {
  flex: 1;
  min-width: 0;
}
.label {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text);
}
</style>
