<script setup lang="ts">
import { toRef } from "vue";

import type { Entry } from "../api";
import { providePromptResponses } from "../composables/usePromptResponses";
import { provideRecordings } from "../composables/useRecordings";

const props = defineProps<{ entry: Entry }>();

const entryId = toRef(() => props.entry.id);

// Loaded once per entry: the body's strip and every question's strip read the
// recordings, and the Questions tab reads the responses.
provideRecordings(entryId);
providePromptResponses(entryId);
</script>

<template>
  <RouterView />
</template>
