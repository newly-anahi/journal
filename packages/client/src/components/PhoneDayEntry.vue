<script setup lang="ts">
import { toRef } from "vue";

import type { Entry } from "../api";
import { provideRecordings } from "../composables/useRecordings";

const props = defineProps<{ entry: Entry }>();

// Loaded once per entry: the body's strip and every question's strip read it.
provideRecordings(toRef(() => props.entry.id));
</script>

<template>
  <RouterView />
</template>
