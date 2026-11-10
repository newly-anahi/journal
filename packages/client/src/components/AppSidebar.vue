<script setup lang="ts">
import {
  Button,
  Icon,
  ListGroup,
  ListGroupItem,
  Sidebar,
  ThemeToggle,
  usePersistedRef,
} from "@journal/ui-common";
import { CalendarDays, Download, Lock, Plus, Type } from "lucide-vue-next";
import { DateTime } from "luxon";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import type { Entry } from "../api";
import { useAuth } from "../composables/useAuth";
import { useEntries } from "../composables/useEntries";
import { downloadEverythingMarkdown } from "../export";

const { entries } = useEntries();
const { lock } = useAuth();
const route = useRoute();
const router = useRouter();

// route.params.id is string | string[] in general (repeated-segment routes);
// this app never has that, but the type doesn't know it.
const activeId = computed(() => {
  const id = route.params.id;
  return Array.isArray(id) ? id[0] : id;
});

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

const exportError = ref<string | null>(null);

async function exportEverything() {
  exportError.value = null;
  try {
    await downloadEverythingMarkdown();
  } catch (e) {
    exportError.value = e instanceof Error ? e.message : String(e);
  }
}

// ISO -> name or Jan 2, 2020
function entryLabel(entry: Entry): string {
  if (labelBy.value === "name") return entry.name;
  return DateTime.fromISO(entry.entry_date, { zone: "utc" }).toFormat(
    "MMM d, yyyy",
  );
}
</script>

<template>
  <Sidebar>
    <Button variant="accent" @click="router.push('/entries/new')">
      <Icon :icon="Plus" />
      New entry
    </Button>
    <ListGroup>
      <ListGroupItem
        v-for="entry in entries"
        :key="entry.id"
        :active="entry.id === activeId"
        @click="router.push(`/entries/${entry.id}`)"
      >
        {{ entryLabel(entry) }}
      </ListGroupItem>
    </ListGroup>
    <template #footer>
      <Button block @click="toggleLabelBy">
        <Icon :icon="labelBy === 'name' ? CalendarDays : Type" />
        {{ labelBy === "name" ? "Show dates" : "Show names" }}
      </Button>
      <Button block @click="exportEverything">
        <Icon :icon="Download" />
        {{ exportError ?? "Export everything" }}
      </Button>
      <ThemeToggle />
      <Button block @click="lock">
        <Icon :icon="Lock" />
        Lock
      </Button>
    </template>
  </Sidebar>
</template>
