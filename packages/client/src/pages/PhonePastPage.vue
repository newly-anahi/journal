<script setup lang="ts">
import { Alert, Button } from "@journal/ui-common";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { currentMonth, readMonthParam } from "../calendarMonth";
import CalendarMonth from "../components/CalendarMonth.vue";
import EntrySearchList from "../components/EntrySearchList.vue";
import { useEntries } from "../composables/useEntries";
import { useMoods } from "../composables/useMoods";

const route = useRoute();
const router = useRouter();
const { entries, loaded, loadError, loadEntries } = useEntries();
// A failed load leaves the calendar without tints.
const { moods, loadMoods } = useMoods();
loadMoods();

// The month lives in the URL (`?month=2026-12`), so back and reload keep it.
const month = computed({
  get: () => readMonthParam(route.query.month) ?? currentMonth(),
  set: (next: string) => {
    router.push({ name: "phone-past", query: { month: next } });
  },
});

const entryDates = computed(
  () => new Set(entries.value.map((e) => e.entry_date)),
);

function openDay(date: string) {
  const query = { from: "past" };
  return router.push({ name: "phone-day", params: { date }, query });
}
</script>

<template>
  <div class="phone-past">
    <div v-if="loadError !== null" class="load-error">
      <Alert>{{ loadError }}</Alert>
      <Button @click="loadEntries">Try again</Button>
    </div>
    <p v-else-if="!loaded" class="note">Loading…</p>
    <template v-else>
      <EntrySearchList :entries="entries" @select="openDay" />
      <CalendarMonth
        v-model:month="month"
        :entry-dates="entryDates"
        shown-date=""
        :moods="moods"
        @select="openDay"
      />
    </template>
  </div>
</template>

<style scoped lang="scss">
.phone-past {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem;
  font-family: var(--font-sans);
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
