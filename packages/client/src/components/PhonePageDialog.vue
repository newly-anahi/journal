<script setup lang="ts">
import { Button, Confirm, FormDialog, TextInput } from "@journal/ui-common";
import { DateTime } from "luxon";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import type { Entry } from "../api";
import { useEntries, type EntryChange } from "../composables/useEntries";
import { discardClipsOf } from "../composables/useRecordings";
import { messageOf } from "../errors";
import { downloadEntryMarkdown } from "../export";
import { hasChange, pageChange } from "../pageOptions";
import { savePage, savePageText } from "../pageSave";
import PhoneNotSaved from "./PhoneNotSaved.vue";

// How long a delete waits for what's typed or recorded to be saved.
const SAVE_WAIT_MS = 5000;

// One day page's name, day, export and delete. Mounted only while open.
const props = defineProps<{ entry: Entry }>();

const emit = defineEmits<{ close: [] }>();

const route = useRoute();
const router = useRouter();
const { entries, patchEntry, reloadEntries, removeEntry } = useEntries();

// What's running, in words.
const busy = ref<string | null>(null);
const message = ref<string | null>(null);
// A save or a delete is on its way: the dialog stays, so nothing can be typed
// for a page about to change.
let writing = false;
let closed = false;

function close() {
  if (!writing) emit("close");
}

onBeforeUnmount(() => {
  closed = true;
});

// ============= Save =============

const today = DateTime.now().toISODate();
const name = ref(props.entry.name);
const day = ref(props.entry.entry_date);
const saving = ref(false);
const canSave = computed(
  () =>
    busy.value === null &&
    day.value !== "" &&
    (day.value === props.entry.entry_date || day.value <= today),
);

// A load can change the name. An edited box is left alone.
watch(
  () => props.entry.name,
  (next, previous) => {
    if (name.value === previous) name.value = next;
  },
);

// What isn't saved stops a move or an export. False also once the dialog closed.
async function saveFirst(refusal: string, save = savePage): Promise<boolean> {
  const unsaved = await save(props.entry.entry_date, props.entry.id);
  if (closed) return false;
  if (unsaved.length === 0) return true;

  message.value = `Not saved: ${unsaved.join(", ")}. ${refusal}`;
  return false;
}

const listed = (id: string) => entries.value.find((e) => e.id === id);

// Resolves to whether the page has what was sent.
async function send(change: EntryChange): Promise<boolean> {
  const { id, entry_date: from } = props.entry;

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
      message.value = "Can't tell if it saved. Try again";
      return false;
    }
    if (hasChange(listed(id), change)) return true;

    message.value = messageOf(e);
    return false;
  }
}

function changeNow() {
  const page = listed(props.entry.id) ?? props.entry;

  return pageChange(page, name.value, day.value);
}

// A day page is found by its day, so the app follows it there.
async function follow(from: string, to: string) {
  // Unless the screen was left meanwhile, like at midnight.
  if (route.params.date !== from) return;

  await router.replace({
    name: "phone-day",
    params: { date: to },
    query: route.query,
  });
}

async function save() {
  if (Object.keys(changeNow()).length === 0) {
    emit("close");
    return;
  }
  const from = props.entry.entry_date;
  saving.value = true;
  message.value = null;

  // Text typed for the old day is sent before the page leaves it.
  const isMove = day.value !== from;
  if (!isMove || (await saveFirst("Nothing was moved."))) {
    writing = true;
    const change = changeNow();
    const saved = await send(change);
    writing = false;

    if (saved) {
      if (change.entry_date !== undefined)
        await follow(from, change.entry_date);
      emit("close");
    }
  }
  saving.value = false;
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
  <FormDialog
    title="Page options"
    :saving="saving"
    :can-save="canSave"
    :error="message"
    @save="save"
    @close="close"
  >
    <div class="phone-page-dialog">
      <TextInput v-model="name" aria-label="Page name" />
      <TextInput
        v-model="day"
        type="date"
        :max="today"
        aria-label="Page date"
      />
      <Button :disabled="busy !== null || saving" @click="exportPage">
        Export
      </Button>
      <p v-if="busy !== null" class="status" role="status">{{ busy }}</p>
      <PhoneNotSaved
        v-if="deleteFailed"
        message="Not deleted."
        @retry="remove"
      />
    </div>
    <template #delete>
      <Confirm
        title="Delete this page?"
        message="The diary, answers and voice notes of this day are deleted for good"
        confirm-label="Delete"
        variant="danger"
      >
        <Button
          variant="danger"
          :disabled="busy !== null || saving"
          @click="remove"
        >
          Delete
        </Button>
      </Confirm>
    </template>
  </FormDialog>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

// The modal is teleported out of the phone layout, so sizes are set here.
.phone-page-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;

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
.status {
  @include p.note;
  margin: 0;
}
</style>
