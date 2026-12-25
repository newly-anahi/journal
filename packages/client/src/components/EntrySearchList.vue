<script setup lang="ts">
import { TextInput } from "@journal/ui-common";
import { computed } from "vue";

import type { Entry } from "../api";
import { formatDisplayDate } from "../dates";
import { filterEntries } from "../entrySearch";

// The search box, and with a query the matching entries, as given (the caller
// sorts). Each row is the day, the entry's name when it isn't the default date,
// and the body's first line.
const props = defineProps<{ entries: Entry[] }>();

const emit = defineEmits<{ select: [date: string] }>();

const query = defineModel<string>("query", { required: true });
const shown = computed(() => filterEntries(props.entries, query.value));
const searching = computed(() => query.value.trim() !== "");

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
    <TextInput v-model="query" placeholder="Search" aria-label="Search" />
    <p class="hint">Searches diary pages, not answers</p>

    <div v-if="searching" class="results">
      <p v-if="shown.length === 0" class="empty">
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
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.entry-search-list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;

  .text-input {
    min-height: 44px;
    font-size: 16px;
  }
}
.hint {
  @include p.note;
  margin: 0;
}
.results {
  @include p.card;
  margin-top: 0.5rem;
}
.empty {
  @include p.note;
  margin: 0;
  padding-block: 0.75rem;
}
.row {
  @include p.bare;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  width: 100%;
  min-height: 48px;
  padding-block: 0.5rem;

  &:not(:last-child) {
    border-bottom: 1px solid var(--color-border-soft);
  }
}
.day {
  font-weight: 600;
  font-size: 0.875rem;
}
.name {
  font-size: 0.875rem;
}
.preview {
  @include p.note;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
