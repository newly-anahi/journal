<script setup lang="ts">
import { Alert, Button, Confirm, Modal, TextInput } from "@journal/ui-common";
import { DateTime } from "luxon";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import type { Entry } from "../api";
import {
  entryDrafts,
  useEntries,
  type EntryChange,
} from "../composables/useEntries";
import { discardClipsOf } from "../composables/useRecordings";
import { formatDisplayDate } from "../dates";
import { messageOf } from "../errors";
import { downloadEntryMarkdown } from "../export";
import { savePage, savePageText } from "../pageSave";
import PhoneNotSaved from "./PhoneNotSaved.vue";

// How long a delete waits for what's typed or recorded to be saved.
const SAVE_WAIT_MS = 5000;

// One day page's name, day, export and delete. Mounted only while open. The
// name saves when the dialog closes or the app is hidden.
const props = defineProps<{ entry: Entry }>();

const emit = defineEmits<{ close: [] }>();

const route = useRoute();
const router = useRouter();
const { entries, patchEntry, reloadEntries, removeEntry } = useEntries();

// What's running, in words.
const busy = ref<string | null>(null);
const message = ref<string | null>(null);
// A move or a delete is on its way: the dialog stays, so nothing can be typed
// for a page about to change.
let writing = false;
let closed = false;

function close() {
  if (!writing) emit("close");
}

// ============= Name =============

// The name as last committed, saved or not.
function committedName() {
  return entryDrafts.get(props.entry.id)?.name ?? props.entry.name;
}

const name = ref(committedName());

// A load can change the name. An edited box is left alone.
watch(
  () => props.entry.name,
  (next, previous) => {
    if (name.value === previous) name.value = next;
  },
);

// A blank box keeps the name there was.
function commitName() {
  const id = props.entry.id;
  // Deleted: its name has nowhere to go.
  if (!entries.value.some((e) => e.id === id)) return;

  const typed = name.value.trim();
  if (typed !== "" && typed !== committedName()) {
    entryDrafts.schedule(id, { ...entryDrafts.get(id), name: typed });
  }
  entryDrafts.flush(id);
}

// Android can end a hidden app without closing the dialog.
function commitWhenHidden() {
  if (document.visibilityState === "hidden") commitName();
}

document.addEventListener("visibilitychange", commitWhenHidden);
onBeforeUnmount(() => {
  closed = true;
  document.removeEventListener("visibilitychange", commitWhenHidden);
  commitName();
});

// ============= Move =============

const today = DateTime.now().toISODate();
const day = ref(props.entry.entry_date);
const canMove = computed(
  () =>
    day.value !== "" &&
    day.value <= today &&
    day.value !== props.entry.entry_date,
);

// What isn't saved stops a move or an export. False also once the dialog closed.
async function saveFirst(refusal: string, save = savePage): Promise<boolean> {
  commitName();
  const unsaved = await save(props.entry.entry_date, props.entry.id);
  if (closed) return false;
  if (unsaved.length === 0) return true;

  message.value = `Not saved: ${unsaved.join(", ")}. ${refusal}`;
  return false;
}

const listed = (id: string) => entries.value.find((e) => e.id === id);

// The move, and a default name follows its date. Resolves to whether it moved.
async function sendMove(from: string, to: string): Promise<boolean> {
  const { id } = props.entry;
  const change: EntryChange = { entry_date: to };
  if (listed(id)?.name === formatDisplayDate(from)) {
    change.name = formatDisplayDate(to);
  }

  try {
    await patchEntry(id, change);
    return true;
  } catch (e) {
    if (e instanceof Error && "status" in e && e.status === 409) {
      day.value = from;
      message.value = "That day already has a page";
      return false;
    }

    // The server may have applied it, and the reply got lost.
    try {
      await reloadEntries();
    } catch {
      message.value = "Can't tell if it moved. Try again";
      return false;
    }
    if (listed(id)?.entry_date === to) return true;

    message.value = messageOf(e);
    return false;
  }
}

async function move() {
  const { id, entry_date: from } = props.entry;
  const to = day.value;
  busy.value = "Saving...";
  message.value = null;

  if (await saveFirst("Nothing was moved.")) {
    writing = true;
    if (await sendMove(from, to)) {
      // So closing doesn't put the old default name back.
      name.value = listed(id)?.name ?? name.value;
      // Unless the screen was left meanwhile, like at midnight.
      if (route.params.date === from) {
        await router.replace({
          name: "phone-day",
          params: { date: to },
          query: route.query,
        });
      }
    }
    writing = false;
  }
  busy.value = null;
}

// ============= Export =============

async function exportPage() {
  busy.value = "Saving...";
  message.value = null;

  // The file holds no voice notes, so it waits for none.
  if (await saveFirst("Nothing was exported.", savePageText)) {
    busy.value = "Exporting...";
    try {
      await downloadEntryMarkdown(props.entry);
    } catch (e) {
      message.value = messageOf(e);
    }
  }
  busy.value = null;
}

// ============= Delete =============

const deleteFailed = ref(false);

async function remove() {
  const { id, entry_date: date } = props.entry;
  busy.value = "Deleting...";
  message.value = null;
  deleteFailed.value = false;
  // A delete confirmed must not be dropped by a tap outside.
  writing = true;

  // Saved where it can be: the delete goes ahead without it.
  const waited = new Promise((resolve) => setTimeout(resolve, SAVE_WAIT_MS));
  await Promise.race([savePage(date, id), waited]);
  if (closed) return;

  try {
    await removeEntry(id);
    discardClipsOf(`${date}/`);
  } catch {
    deleteFailed.value = true;
  }
  writing = false;
  busy.value = null;
}
</script>

<template>
  <Modal :model-value="true" @update:model-value="close">
    <div class="phone-page-dialog">
      <TextInput v-model="name" aria-label="Page name" />
      <PhoneNotSaved
        v-if="entryDrafts.errorOf(entry.id) !== null"
        @retry="commitName"
      />
      <div class="move">
        <TextInput
          v-model="day"
          type="date"
          :max="today"
          aria-label="Page date"
        />
        <Button :disabled="busy !== null || !canMove" @click="move"
          >Move</Button
        >
      </div>
      <Button :disabled="busy !== null" @click="exportPage">Export</Button>
      <p v-if="busy !== null" class="status" role="status">{{ busy }}</p>
      <Alert v-if="message !== null">{{ message }}</Alert>
      <PhoneNotSaved
        v-if="deleteFailed"
        message="Not deleted."
        @retry="remove"
      />
      <Confirm
        title="Delete this page?"
        message="The diary, answers and voice notes of this day are deleted for good"
        confirm-label="Delete"
        variant="danger"
      >
        <Button variant="danger" :disabled="busy !== null" @click="remove">
          Delete
        </Button>
      </Confirm>
      <Button :disabled="busy !== null" @click="close">Done</Button>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

// The modal is teleported out of the phone layout, so sizes are set here.
.phone-page-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  color: var(--color-text);

  .button {
    justify-content: center;
    min-height: r.$touch-target;
  }

  .text-input {
    min-width: 0;
    min-height: r.$touch-target;
    font-size: 16px;
  }
}
.move {
  display: flex;
  gap: 0.5rem;

  .text-input {
    flex: 1;
  }
}
.status {
  @include p.note;
  margin: 0;
}
</style>
