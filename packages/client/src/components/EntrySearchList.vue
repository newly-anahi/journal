<script setup lang="ts">
import { TextInput } from "@journal/ui-common";
import { computed, onMounted } from "vue";

import type { Entry } from "../api";
import { onAppReturn } from "../composables/useAppReturn";
import { useSearchTexts } from "../composables/useSearchTexts";
import { formatDisplayDate } from "../dates";
import { searchEntries } from "../entrySearch";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";

// The search box, and with a query the matching days, in the order of `entries`.
// Each row is the day, the entry's name when it isn't the default date, and the
// first line that matches.
const props = defineProps<{ entries: Entry[] }>();

const emit = defineEmits<{ select: [date: string] }>();

const query = defineModel<string>("query", { required: true });
const searching = computed(() => query.value.trim() !== "");

const { answers, voiceTexts, loadSearchTexts, wasUsed } = useSearchTexts();
const {
  rows: answerRows,
  loaded: answersLoaded,
  error: answersError,
} = answers;
const { rows: voiceRows, loaded: voiceLoaded, error: voiceError } = voiceTexts;

// Loads at first use, then again each time the search is reopened.
onMounted(() => {
  if (wasUsed() || searching.value) loadSearchTexts();
});
function onFocus() {
  if (!wasUsed()) loadSearchTexts();
}
onAppReturn(async () => {
  if (wasUsed()) loadSearchTexts();
});

const results = computed(() =>
  searchEntries(props.entries, answerRows.value, voiceRows.value, query.value),
);

const answersFailure = computed(() =>
  answersLoaded.value ? null : answersError.value,
);
const voiceFailure = computed(() =>
  voiceLoaded.value ? null : voiceError.value,
);
const answersPending = computed(
  () => !answersLoaded.value && answersError.value === null,
);
const voicePending = computed(
  () => !voiceLoaded.value && voiceError.value === null,
);

function customName(entry: Entry) {
  const day = formatDisplayDate(entry.entry_date);
  return entry.name === day ? "" : entry.name;
}
</script>

<template>
  <div class="entry-search-list">
    <TextInput
      v-model="query"
      placeholder="Search"
      aria-label="Search"
      @focus="onFocus"
    />

    <template v-if="searching">
      <p v-if="answersPending" class="status" role="status">
        Searching diary pages. Answers are loading...
      </p>
      <p v-else-if="voicePending" class="status" role="status">
        Voice notes are loading...
      </p>
      <PhoneLoadFailure
        v-if="answersFailure !== null"
        :message="`Answers didn't load: ${answersFailure}`"
        @retry="answers.load"
      />
      <PhoneLoadFailure
        v-if="voiceFailure !== null"
        :message="`Voice notes didn't load: ${voiceFailure}`"
        @retry="voiceTexts.load"
      />

      <div
        v-if="results.length > 0 || (!answersPending && !voicePending)"
        class="results"
      >
        <p v-if="results.length === 0" class="empty">
          {{ entries.length === 0 ? "No entries yet." : "No entries match." }}
        </p>
        <button
          v-for="{ entry, line } in results"
          :key="entry.id"
          type="button"
          class="row"
          @click="emit('select', entry.entry_date)"
        >
          <span class="day">{{ formatDisplayDate(entry.entry_date) }}</span>
          <span v-if="customName(entry) !== ''" class="name">
            {{ customName(entry) }}
          </span>
          <span v-if="line?.source !== undefined" class="source">
            {{ line.source }}
          </span>
          <span v-if="line" class="preview">{{ line.text }}</span>
        </button>
      </div>
    </template>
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
.status {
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
.source {
  font-weight: 600;
}
.source,
.preview {
  @include p.note;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
