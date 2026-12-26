<script setup lang="ts">
import { Icon, Section, TextInput } from "@journal/ui-common";
import { Search } from "lucide-vue-next";
import { computed, onMounted } from "vue";

import type { Entry } from "../api";
import { onAppReturn } from "../composables/useAppReturn";
import { useSearchTexts } from "../composables/useSearchTexts";
import { searchEntries } from "../entrySearch";
import PhoneEntryRow from "./PhoneEntryRow.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";

// The search box, and with a query the matching days, in the order of `entries`.
// Each row holds the first line that matches.
const props = defineProps<{ entries: Entry[] }>();

const emit = defineEmits<{ select: [date: string] }>();

const NAME = "Search everything you've written";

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

const answersPending = computed(
  () => !answersLoaded.value && answersError.value === null,
);
const voicePending = computed(
  () => !voiceLoaded.value && voiceError.value === null,
);
// "No match" only when nothing was left out, or left old.
const searchedAll = computed(
  () =>
    !answersPending.value &&
    !voicePending.value &&
    answersError.value === null &&
    voiceError.value === null,
);
</script>

<template>
  <div class="entry-search-list">
    <div class="search">
      <Icon :icon="Search" :size="18" class="magnifier" />
      <TextInput
        v-model="query"
        :placeholder="NAME"
        :aria-label="NAME"
        @focus="onFocus"
      />
    </div>

    <template v-if="searching">
      <p v-if="answersPending" class="status" role="status">
        Searching diary pages. Answers are loading...
      </p>
      <p v-else-if="voicePending" class="status" role="status">
        Voice notes are loading...
      </p>
      <PhoneLoadFailure
        v-if="answersError !== null"
        :message="`Answers didn't load: ${answersError}`"
        :retry="answers.load"
      />
      <PhoneLoadFailure
        v-if="voiceError !== null"
        :message="`Voice notes didn't load: ${voiceError}`"
        :retry="voiceTexts.load"
      />

      <Section v-if="results.length > 0 || searchedAll" class="results">
        <p v-if="results.length === 0" class="empty">
          {{ entries.length === 0 ? "No entries yet" : "No entries match" }}
        </p>
        <PhoneEntryRow
          v-for="{ entry, line } in results"
          :key="entry.id"
          :entry="entry"
          :line="line"
          @open="emit('select', entry.entry_date)"
        />
      </Section>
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
    width: 100%;
    min-height: 44px;
    padding-left: 2rem;
    font-size: 16px;
  }
}
.search {
  position: relative;
}
// Over the box's left padding: a tap on it reaches the box.
.magnifier {
  position: absolute;
  top: 50%;
  left: 0.5rem;
  transform: translateY(-50%);
  color: var(--color-flower);
  pointer-events: none;
}
.status {
  @include p.note;
  margin: 0;
}
.results {
  margin-top: 0.5rem;
}
.empty {
  @include p.note;
  margin: 0;
  padding-block: 0.75rem;
}
</style>
