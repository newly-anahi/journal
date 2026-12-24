<script setup lang="ts">
import { Alert, Button, TagChip } from "@journal/ui-common";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { currentMonth, readMonthParam } from "../calendarMonth";
import CalendarMonth from "../components/CalendarMonth.vue";
import EntrySearchList from "../components/EntrySearchList.vue";
import { useEntries } from "../composables/useEntries";
import { useMoods } from "../composables/useMoods";
import { useShownDate } from "../composables/useShownDate";

// Calendar or List of the same entries. Needs no entry of its own: a tapped
// day opens its Journal tab, which shows StartDay when the day has none.
const route = useRoute();
const router = useRouter();
const { entries, loaded, loadError, loadEntries } = useEntries();
const { shownDate } = useShownDate();
// A failed load leaves the calendar without tints.
const { moods, loadMoods } = useMoods();
loadMoods();

const view = ref<"calendar" | "list">("calendar");

// The month lives in the URL (`?month=2026-11`), so back/forward and reload keep it.
const month = computed({
  get: () => readMonthParam(route.query.month) ?? currentMonth(),
  set: (next: string) => {
    router.push({ name: "phone-calendar", query: { month: next } });
  },
});

const entryDates = computed(
  () => new Set(entries.value.map((e) => e.entry_date)),
);

function openDay(date: string) {
  return router.push({ name: "phone-entry", params: { date } });
}
</script>

<template>
  <div class="phone-calendar">
    <div class="toggle" role="group" aria-label="View">
      <TagChip :active="view === 'calendar'" @click="view = 'calendar'">
        Calendar
      </TagChip>
      <TagChip :active="view === 'list'" @click="view = 'list'">List</TagChip>
    </div>

    <div v-if="loadError !== null" class="load-error">
      <Alert>{{ loadError }}</Alert>
      <Button @click="loadEntries">Try again</Button>
    </div>
    <p v-else-if="!loaded" class="note">Loading…</p>
    <CalendarMonth
      v-else-if="view === 'calendar'"
      v-model:month="month"
      :entry-dates="entryDates"
      :shown-date="shownDate"
      :moods="moods"
      @select="openDay"
    />
    <EntrySearchList v-else :entries="entries" @select="openDay" />
  </div>
</template>

<style scoped lang="scss">
.phone-calendar {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem;
  font-family: var(--font-sans);
}
.toggle {
  display: flex;
  justify-content: center;
  gap: 0.5rem;
}
.load-error {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  align-items: center;
}
.note {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
</style>
