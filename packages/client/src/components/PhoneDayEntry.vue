<script setup lang="ts">
import { toRef } from "vue";

import type { Entry } from "../api";
import { onAppReturn } from "../composables/useAppReturn";
import { providePromptResponses } from "../composables/usePromptResponses";
import { provideRecordings } from "../composables/useRecordings";

const props = defineProps<{ entry: Entry }>();

const entryId = toRef(() => props.entry.id);

// Loaded once per entry: the body's strip and every question's strip read the
// recordings, and the Questions tab reads the responses.
const recordings = provideRecordings(entryId);
const promptResponses = providePromptResponses(entryId);
onAppReturn(recordings.reload);
onAppReturn(promptResponses.reload);
</script>

<template>
  <RouterView />
</template>
