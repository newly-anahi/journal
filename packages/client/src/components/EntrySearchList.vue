<script setup lang="ts">
import { TextInput } from "@journal/ui-common";
import { computed, ref } from "vue";

import type { Entry } from "../api";
import { formatDisplayDate } from "../dates";
import { filterEntries } from "../entrySearch";

// Entries as given (the caller sorts), filtered by the search box. Each row is
// the day, the entry's name when it isn't the default date, and the body's
// first line.
const props = defineProps<{ entries: Entry[] }>();

const emit = defineEmits<{ select: [date: string] }>();

const query = ref("");
const shown = computed(() => filterEntries(props.entries, query.value));

function customName(entry: Entry) {
  const day = formatDisplayDate(entry.entry_date);
  return entry.name === day ? "" : entry.name;
}

function firstLine(entry: Entry) {
  const lines = (entry.body ?? "").split("\n");
  return lines.find((line) => line.trim() !== "")?.trim() ?? "";
}
</script>

<template>
  <div class="entry-search-list">
    <TextInput
      v-model="query"
      placeholder="Search entries"
      aria-label="Search entries"
    />
    <p class="hint">Searches entry names and text, not question answers.</p>

    <p v-if="shown.length === 0" class="hint">
      {{ entries.length === 0 ? "No entries yet." : "No entries match." }}
    </p>
    <button
      v-for="entry in shown"
      :key="entry.id"
      type="button"
      class="row"
      @click="emit('select', entry.entry_date)"
    >
      <span class="day">{{ formatDisplayDate(entry.entry_date) }}</span>
      <span v-if="customName(entry) !== ''" class="name">
        {{ customName(entry) }}
      </span>
      <span v-if="firstLine(entry) !== ''" class="preview">
        {{ firstLine(entry) }}
      </span>
    </button>
  </div>
</template>

<style scoped lang="scss">
.entry-search-list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.hint {
  margin: 0 0 0.5rem;
  font-size: 0.75rem;
  color: var(--color-text-muted);
}
.row {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  min-height: 44px;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--color-border-soft);
  border-radius: var(--radius-sm);
  background: var(--color-surface-raised);
  color: var(--color-text);
  font: inherit;
  font-family: var(--font-sans);
  text-align: left;
  cursor: pointer;
}
.day {
  font-weight: 600;
  font-size: 0.875rem;
}
.name {
  font-size: 0.875rem;
}
.preview {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 0.8125rem;
  color: var(--color-text-muted);
}
</style>
