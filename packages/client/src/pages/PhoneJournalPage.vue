<script setup lang="ts">
import { computed } from "vue";

import EntryBodyEditor from "../components/EntryBodyEditor.vue";
import { useDateParam } from "../composables/useDateParam";
import { useEntries } from "../composables/useEntries";

// PhoneDayPage only mounts this for a day that has an entry.
const { findEntry } = useEntries();
const date = useDateParam();
const entry = computed(() => findEntry(date.value));
</script>

<template>
  <EntryBodyEditor v-if="entry" :entry="entry" body-only />
</template>
