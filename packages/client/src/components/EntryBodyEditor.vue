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
import { useAutosave } from "../composables/useAutosave";
import { useEntries } from "../composables/useEntries";
import { downloadEntryMarkdown } from "../export";
import MoodPicker from "./MoodPicker.vue";
import VoiceNotes from "./VoiceNotes.vue";

// `bodyOnly` hides name, date, export and delete: the phone edits the body alone.
// The hidden fields keep the entry's values, so the full-replace save is unchanged.
const props = defineProps<{ entry: Entry; bodyOnly?: boolean }>();

const emit = defineEmits<{ deleted: [] }>();

const { updateEntry, removeEntry } = useEntries();
const { error, attempt } = useAction();

// The editor types into its own draft; the shared list changes only after a
// save succeeds. An entry's body is nullable in the DB (a fresh entry starts
// with null), but the textarea deals in strings, so empty stands in for null.
const name = ref(props.entry.name);
const entryDate = ref(props.entry.entry_date);
const body = ref(props.entry.body ?? "");

function snapshot(): UpdateEntryBody {
  return {
    entry_date: entryDate.value,
    name: name.value,
    body: body.value,
  };
}

// Full replace (PUT): sends every field, whichever one triggered the save.
const autosave = useAutosave((value: UpdateEntryBody) => {
  return attempt(() => updateEntry(props.entry.id, value));
});

// A cleared date input is "", not a date: nothing to save until one is picked.
watch([name, entryDate, body], () => {
  if (entryDate.value === "") return;
  autosave.schedule(snapshot());
});

function exportEntry() {
  return attempt(() =>
    downloadEntryMarkdown({ ...props.entry, ...snapshot() }),
  );
}

async function remove() {
  autosave.cancel();

  const removed = await attempt(() => removeEntry(props.entry.id));
  if (removed) {
    emit("deleted");
  } else {
    autosave.schedule(snapshot());
  }
}
</script>

<template>
  <section class="body-editor">
    <header v-if="!bodyOnly">
      <TextInput
        v-model="name"
        variant="heading"
        class="entry-name"
        @blur="autosave.flush"
      />
      <TextInput
        v-model="entryDate"
        type="date"
        class="entry-date"
        @change="autosave.flush"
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
    <div v-if="error !== null" class="save-error">
      <Alert>{{ error }}</Alert>
    </div>
    <TextArea
      v-model="body"
      placeholder="Tell me about your day..."
      class="entry-body"
      @blur="autosave.flush"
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
.save-error {
  margin-bottom: 1rem;
}
.entry-body {
  flex: 1;
  min-height: 0;
}
</style>
