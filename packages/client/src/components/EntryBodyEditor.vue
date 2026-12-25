<script setup lang="ts">
import {
  Alert,
  Button,
  Confirm,
  Icon,
  TextArea,
  TextInput,
} from "@journal/ui-common";
import { Download, Trash2 } from "lucide-vue-next";
import { ref, watch } from "vue";

import type { Entry, UpdateEntryBody } from "../api";
import { useAction } from "../composables/useAction";
import { useDraft } from "../composables/useDraft";
import { entryDrafts, useEntries } from "../composables/useEntries";
import { downloadEntryMarkdown } from "../export";
import MoodPicker from "./MoodPicker.vue";
import VoiceNotes from "./VoiceNotes.vue";

// `bodyOnly` hides name, date, export and delete: the phone edits the body alone.
// The hidden fields keep the entry's values, so the full-replace save is unchanged.
const props = defineProps<{ entry: Entry; bodyOnly?: boolean }>();

const emit = defineEmits<{ deleted: [] }>();

const { removeEntry } = useEntries();
const { error, attempt } = useAction();
const {
  error: saveError,
  schedule,
  flush,
} = useDraft(entryDrafts, props.entry.id);

// Starts from text an earlier editor couldn't save, else from the entry. The
// shared list changes only after a save succeeds. An entry's body is nullable
// in the DB (a fresh entry starts with null), but the textarea deals in
// strings, so empty stands in for null.
const initial = entryDrafts.get(props.entry.id) ?? props.entry;
const name = ref(initial.name);
const entryDate = ref(initial.entry_date);
const body = ref(initial.body ?? "");

// Full replace (PUT): every field, whichever one changed.
function snapshot(): UpdateEntryBody {
  return {
    // "" is a cleared date input: the saved date stands until one is picked.
    entry_date:
      entryDate.value === "" ? props.entry.entry_date : entryDate.value,
    name: name.value,
    body: body.value,
  };
}

// Text saved elsewhere replaces the boxes', unless some is still unsaved here.
watch(
  [
    () => props.entry.name,
    () => props.entry.entry_date,
    () => props.entry.body,
  ],
  ([savedName, savedDate, savedBody]) => {
    if (entryDrafts.get(props.entry.id) !== undefined) return;

    name.value = savedName;
    entryDate.value = savedDate;
    body.value = savedBody ?? "";
  },
);

watch([name, entryDate, body], () => {
  // Text that came from the entry isn't a draft.
  const isSaved =
    entryDrafts.get(props.entry.id) === undefined &&
    name.value === props.entry.name &&
    entryDate.value === props.entry.entry_date &&
    body.value === (props.entry.body ?? "");
  if (!isSaved) schedule(snapshot());
});

function exportEntry() {
  return attempt(() =>
    downloadEntryMarkdown({ ...props.entry, ...snapshot() }),
  );
}

async function remove() {
  const removed = await attempt(() => removeEntry(props.entry.id));
  if (removed) emit("deleted");
}
</script>

<template>
  <section class="body-editor">
    <header v-if="!bodyOnly">
      <TextInput
        v-model="name"
        variant="heading"
        class="entry-name"
        @blur="flush"
      />
      <TextInput
        v-model="entryDate"
        type="date"
        class="entry-date"
        @change="flush"
      />
      <Button class="export-button" @click="exportEntry">
        <Icon :icon="Download" />
      </Button>
      <Confirm
        title="Delete this entry?"
        message="This can't be undone."
        confirm-label="Delete"
        variant="danger"
      >
        <Button variant="danger" class="delete-button" @click="remove">
          <Icon :icon="Trash2" />
        </Button>
      </Confirm>
    </header>
    <MoodPicker :date="entry.entry_date" class="mood" />
    <div v-if="error !== null || saveError !== null" class="errors">
      <Alert v-if="error !== null">{{ error }}</Alert>
      <Alert v-if="saveError !== null">{{ saveError }}</Alert>
    </div>
    <TextArea
      v-model="body"
      placeholder="Tell me about your day..."
      class="entry-body"
      @blur="flush"
    />
    <VoiceNotes />
  </section>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

.body-editor {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 1.5rem;
  box-sizing: border-box;

  @include r.phone {
    padding: 1rem;
  }
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1rem;

  @include r.phone {
    flex-wrap: wrap;
  }
}
.entry-name {
  flex: 1;
  min-width: 0;

  @include r.phone {
    flex-basis: 100%;
  }
}
.entry-date {
  flex-shrink: 0;
}
.export-button,
.delete-button {
  flex-shrink: 0;
}
.mood {
  margin-bottom: 0.5rem;
}
.errors {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 1rem;
}
.entry-body {
  flex: 1;
  min-height: 0;
}
</style>
