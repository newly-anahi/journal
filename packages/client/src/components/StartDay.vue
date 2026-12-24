<script setup lang="ts">
import { Alert, Button, usePersistedRef } from "@journal/ui-common";
import { computed, ref } from "vue";

import { api, type Entry, type PromptGroup } from "../api";
import { useAction } from "../composables/useAction";
import { useEntries } from "../composables/useEntries";
import { formatDisplayDate } from "../dates";
import { sortByName } from "../sort";
import {
  decodeSelection,
  encodeSelection,
  keepExistingGroups,
} from "../startDaySelection";
import GroupPicker from "./GroupPicker.vue";
import MoodPicker from "./MoodPicker.vue";

const props = defineProps<{ date: string }>();
const emit = defineEmits<{ started: [entry: Entry] }>();

const { loadEntries, loadError, findEntry, createEntry } = useEntries();
const { error, attempt } = useAction();
const groups = ref<PromptGroup[]>([]);
const groupsLoaded = ref(false);
const starting = ref(false);

function isString(value: string): value is string {
  return typeof value === "string";
}

// One key for the whole selection; the last start's choice preselects.
const remembered = usePersistedRef<string>(
  "journal-start-day-groups",
  "",
  isString,
);
const selectedIds = computed(() => decodeSelection(remembered.value));

// The groups load once per mount; the remembered selection is then trimmed to
// the groups that still exist.
attempt(async () => {
  groups.value = sortByName(await api.promptGroup.list());
  remembered.value = encodeSelection(
    keepExistingGroups(selectedIds.value, groups.value),
  );
  groupsLoaded.value = true;
});

function toggleGroup(id: string) {
  const next = selectedIds.value.includes(id)
    ? selectedIds.value.filter((selected) => selected !== id)
    : [...selectedIds.value, id];

  remembered.value = encodeSelection(next);
}

// Another device may have started this day since the list loaded: a fresh load
// lets that entry win, and its groups are left as that device chose them.
async function reloadFindEntry(): Promise<Entry | undefined> {
  await loadEntries();
  if (loadError.value !== null) throw new Error(loadError.value);

  return findEntry(props.date);
}

async function createWithGroups(): Promise<Entry> {
  const chosen = keepExistingGroups(selectedIds.value, groups.value);
  const entry = await createEntry(props.date);

  for (const groupId of chosen) {
    await api.entry.addPromptGroup(entry.id, { group_id: groupId });
  }

  return entry;
}

async function start() {
  if (starting.value) return;

  starting.value = true;
  await attempt(async () => {
    const entry = (await reloadFindEntry()) ?? (await createWithGroups());
    emit("started", entry);
  });
  starting.value = false;
}
</script>

<template>
  <section class="start-day">
    <h1>{{ formatDisplayDate(date) }}</h1>
    <MoodPicker :date="date" />
    <p class="note">Which questions for this day?</p>
    <GroupPicker
      v-if="groupsLoaded"
      :groups="groups"
      :selected-ids="selectedIds"
      @toggle="toggleGroup"
    />
    <Alert v-if="error !== null">{{ error }}</Alert>
    <Button
      variant="accent"
      :disabled="!groupsLoaded || starting"
      @click="start"
    >
      Start
    </Button>
  </section>
</template>

<style scoped lang="scss">
.start-day {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  font-family: var(--font-sans);

  h1 {
    font-family: var(--font-serif);
    margin: 0;
    color: var(--color-text);
  }
}
.note {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
</style>
