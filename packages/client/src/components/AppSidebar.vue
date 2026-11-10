<script setup lang="ts">
import {
  Alert,
  Button,
  Icon,
  ListGroup,
  ListGroupItem,
  Sidebar,
  TextInput,
  ThemeToggle,
  usePersistedRef,
} from "@journal/ui-common";
import {
  CalendarDays,
  Download,
  ListChecks,
  Lock,
  Plus,
  Sun,
  Type,
} from "lucide-vue-next";
import { DateTime } from "luxon";
import { ref } from "vue";
import { useRouter } from "vue-router";

import type { Entry } from "../api";
import { useAction } from "../composables/useAction";
import { useAuth } from "../composables/useAuth";
import { useEntries } from "../composables/useEntries";
import { useEntryIdParam } from "../composables/useEntryIdParam";
import { formatSidebarDate } from "../dates";
import { downloadEntriesMarkdown } from "../export";

const { entries, findOrCreateEntry } = useEntries();
const { lock } = useAuth();
const router = useRouter();
const { error, attempt } = useAction();
const activeId = useEntryIdParam();

function isLabelBy(value: string): value is "name" | "date" {
  return value === "name" || value === "date";
}

const labelBy = usePersistedRef<"name" | "date">(
  "journal-sidebar-label-by",
  "name",
  isLabelBy,
);

function toggleLabelBy() {
  labelBy.value = labelBy.value === "name" ? "date" : "name";
}

const pickedDate = ref("");

function openEntry(id: string) {
  return router.push({ name: "entry", params: { id } });
}

// Opens the day's entry, creating it when the day has none.
function openDate(date: string) {
  return attempt(async () => {
    const entry = await findOrCreateEntry(date);
    await openEntry(entry.id);
  });
}

function openToday() {
  return openDate(DateTime.now().toISODate());
}

// Backfill: picking a date opens that day, then the picker clears.
async function openPickedDate() {
  const date = pickedDate.value;
  if (date === "") return;

  await openDate(date);
  pickedDate.value = "";
}

function exportEntries() {
  return attempt(downloadEntriesMarkdown);
}

function entryLabel(entry: Entry): string {
  return labelBy.value === "name"
    ? entry.name
    : formatSidebarDate(entry.entry_date);
}
</script>

<template>
  <Sidebar>
    <Button variant="accent" @click="openToday">
      <Icon :icon="Sun" />
      Today
    </Button>
    <label class="backfill">
      <span><Icon :icon="Plus" :size="14" /> Open another day</span>
      <TextInput v-model="pickedDate" type="date" @change="openPickedDate" />
    </label>
    <Alert v-if="error !== null">{{ error }}</Alert>
    <ListGroup>
      <ListGroupItem
        v-for="entry in entries"
        :key="entry.id"
        :active="entry.id === activeId"
        @click="openEntry(entry.id)"
      >
        {{ entryLabel(entry) }}
      </ListGroupItem>
    </ListGroup>
    <template #footer>
      <Button block @click="router.push({ name: 'prompts' })">
        <Icon :icon="ListChecks" />
        Prompts
      </Button>
      <Button block @click="toggleLabelBy">
        <Icon :icon="labelBy === 'name' ? CalendarDays : Type" />
        {{ labelBy === "name" ? "Show dates" : "Show names" }}
      </Button>
      <Button block @click="exportEntries">
        <Icon :icon="Download" />
        Export entries (text)
      </Button>
      <ThemeToggle />
      <Button block @click="lock">
        <Icon :icon="Lock" />
        Lock
      </Button>
    </template>
  </Sidebar>
</template>

<style scoped lang="scss">
.backfill {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.8125rem;
  color: var(--color-text-muted);
}
</style>
