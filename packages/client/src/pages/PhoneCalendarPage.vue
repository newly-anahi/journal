<script setup lang="ts">
import { Alert, Button, TagChip } from "@journal/ui-common";
import { DateTime } from "luxon";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { currentMonth, readMonthParam } from "../calendarMonth";
import CalendarMonth from "../components/CalendarMonth.vue";
import EntrySearchList from "../components/EntrySearchList.vue";
import WeekReview from "../components/WeekReview.vue";
import { useEntries } from "../composables/useEntries";
import { useMoods } from "../composables/useMoods";
import { useShownDate } from "../composables/useShownDate";
import { readViewParam, reviewedWeek, type CalendarView } from "../weekReview";

// Calendar or List of the same entries, or one Week to look back on. Needs no
// entry of its own: a tapped day opens its Journal tab, which shows StartDay
// when the day has none.
const route = useRoute();
const router = useRouter();
const { entries, loaded, loadError, loadEntries } = useEntries();
const { shownDate } = useShownDate();
// A failed load leaves the calendar without tints.
const { moods, loadMoods } = useMoods();
loadMoods();

// The view, month and week live in the URL
// (`?view=week&week=2026-12-21`), so back and reload keep them.
const view = computed(() => readViewParam(route.query.view));

const month = computed({
  get: () => readMonthParam(route.query.month) ?? currentMonth(),
  set: (next: string) => {
    const query = { ...route.query, month: next };
    router.push({ name: "phone-calendar", query });
  },
});

const week = computed({
  get: () => {
    const today = DateTime.now().toISODate();
    return reviewedWeek(route.query.week, shownDate.value, today);
  },
  set: (next: string) => {
    const query = { ...route.query, week: next };
    router.push({ name: "phone-calendar", query });
  },
});

// Replaces: back shouldn't walk through toggle taps.
// The week goes in the URL with its view, so a day visited from it doesn't move it.
function showView(next: CalendarView) {
  const weekParam = next === "week" ? { week: week.value } : {};
  const query = { ...route.query, ...weekParam, view: next };

  router.replace({ name: "phone-calendar", query });
}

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
      <TagChip :active="view === 'calendar'" @click="showView('calendar')">
        Calendar
      </TagChip>
      <TagChip :active="view === 'list'" @click="showView('list')"
        >List</TagChip
      >
      <TagChip :active="view === 'week'" @click="showView('week')"
        >Week</TagChip
      >
    </div>

    <WeekReview
      v-if="view === 'week'"
      v-model:week-start="week"
      :shown-date="shownDate"
      @select="openDay"
    />
    <div v-else-if="loadError !== null" class="load-error">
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
