<script setup lang="ts">
import { Icon, Section, TextInput } from "@journal/ui-common";
import { Search } from "lucide-vue-next";
import { computed, onMounted } from "vue";

import type { Entry } from "../api";
import { onAppReturn } from "../composables/useAppReturn";
import { useLoad } from "../composables/useLoad";
import { useNotes } from "../composables/useNotes";
import { useSearchTexts } from "../composables/useSearchTexts";
import { searchEntries, searchNotes } from "../entrySearch";
import PhoneEmptyNote from "./PhoneEmptyNote.vue";
import PhoneEntryRow from "./PhoneEntryRow.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";
import PhoneNoteRow from "./PhoneNoteRow.vue";

// The search box, and with a query the matching days, in the order of `entries`,
// then the matching notes. Each row holds the first line that matches.
const props = defineProps<{ entries: Entry[] }>();

const emit = defineEmits<{
  select: [date: string];
  selectNote: [id: string];
}>();

const NAME = "Search days and notes";

const query = defineModel<string>("query", { required: true });
const searching = computed(() => query.value.trim() !== "");

const { answers, voiceTexts, loadSearchTexts, wasUsed } = useSearchTexts();
const {
  rows: answerRows,
  loaded: answersLoaded,
  error: answersError,
} = answers;
const { rows: voiceRows, loaded: voiceLoaded, error: voiceError } = voiceTexts;

const { listed: notes, loaded: notesLoaded, loadNotes } = useNotes();
const { error: notesError, load } = useLoad();
// Loaded elsewhere meanwhile: the failure is old.
const notesFailure = computed(() =>
  notesLoaded.value ? null : notesError.value,
);

function loadTexts() {
  loadSearchTexts();
  if (!notesLoaded.value) load(loadNotes);
}

// Loads at first use; a reopened search loads all but loaded notes again.
onMounted(() => {
  if (wasUsed() || searching.value) loadTexts();
});
function onFocus() {
  if (!wasUsed()) loadTexts();
}
// The notes reload with the other lists.
onAppReturn(async () => {
  if (wasUsed()) loadSearchTexts();
});

const results = computed(() =>
  searchEntries(props.entries, answerRows.value, voiceRows.value, query.value),
);
const noteResults = computed(() =>
  searchNotes(notes.value, voiceRows.value, query.value),
);
const found = computed(
  () => results.value.length > 0 || noteResults.value.length > 0,
);

const answersPending = computed(
  () => !answersLoaded.value && answersError.value === null,
);
const voicePending = computed(
  () => !voiceLoaded.value && voiceError.value === null,
);
const notesPending = computed(
  () => !notesLoaded.value && notesFailure.value === null,
);
// "Nothing matches" only when nothing was left out, or left old.
const searchedAll = computed(
  () =>
    !answersPending.value &&
    !voicePending.value &&
    !notesPending.value &&
    answersError.value === null &&
    voiceError.value === null &&
    notesFailure.value === null,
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
      <p v-else-if="notesPending" class="status" role="status">
        Notes are loading...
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

      <PhoneLoadFailure
        v-if="notesFailure !== null"
        :message="`Notes didn't load: ${notesFailure}`"
        :retry="() => load(loadNotes)"
      />

      <Section v-if="!found && searchedAll" class="results">
        <PhoneEmptyNote>Nothing matches</PhoneEmptyNote>
      </Section>
      <Section v-if="results.length > 0" class="results">
        <PhoneEntryRow
          v-for="{ entry, line } in results"
          :key="entry.id"
          :entry="entry"
          :line="line"
          @open="emit('select', entry.entry_date)"
        />
      </Section>
      <Section v-if="noteResults.length > 0" title="Notes">
        <PhoneNoteRow
          v-for="note in noteResults"
          :key="note.id"
          :name="note.name"
          :line="note.line"
          @open="emit('selectNote', note.id)"
        />
      </Section>
    </template>
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/mixins" as m;
@use "../styles/phone" as p;

.entry-search-list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;

  .text-input {
    @include m.box;
    padding-left: 2rem;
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
</style>
