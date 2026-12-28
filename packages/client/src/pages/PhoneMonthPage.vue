<script setup lang="ts">
import { Section } from "@journal/ui-common";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import {
  currentMonth,
  favoriteEntries,
  readMonthParam,
} from "../calendarMonth";
import CalendarMonth from "../components/CalendarMonth.vue";
import CalendarViewSwitch from "../components/CalendarViewSwitch.vue";
import EntrySearchList from "../components/EntrySearchList.vue";
import PhoneEmptyNote from "../components/PhoneEmptyNote.vue";
import PhoneEntryRow from "../components/PhoneEntryRow.vue";
import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import { useCalendarView } from "../composables/useCalendarView";
import {
  favoriteTicks,
  isFavorite,
  isWritten,
  toggleFavorite,
  useEntries,
} from "../composables/useEntries";
import { useToday } from "../composables/useToday";
import { dayFromQuery } from "../dayColumn";

const route = useRoute();
const router = useRouter();
const { entries, loaded, loadError, loadEntries } = useEntries();

const today = useToday();

// The Calendar tab opens on the view used last.
const { view } = useCalendarView();
view.value = "month";

// The query and month live in the URL (`?q=walk&month=2026-12`), so Back from a
// day brings them back.
function replaceQuery(next: { q?: string; month?: string }) {
  router.replace({ name: "phone-month", query: { ...route.query, ...next } });
}

const queryParam = () => [route.query.q].flat().at(0) ?? "";

// Held here too: the URL follows a moment after the typing.
const typed = ref(queryParam());
const query = computed({
  get: () => typed.value,
  set: (next: string) => {
    typed.value = next;
    replaceQuery({ q: next === "" ? undefined : next });
  },
});
// The Calendar tab, tapped again, clears it.
watch(
  () => route.query.q,
  (q) => {
    if (route.name === "phone-month" && q === undefined) typed.value = "";
  },
);

const month = computed({
  get: () => readMonthParam(route.query.month) ?? currentMonth(),
  set: (next: string) => replaceQuery({ month: next }),
});

const entryDates = computed(() => {
  const written = entries.value.filter(isWritten);
  return new Set(written.map((e) => e.entry_date));
});

// A day just marked has its rose before its page is made.
const favoriteDates = computed(() => {
  const listed = entries.value.map((e) => e.entry_date);
  const dates = [...listed, ...favoriteTicks.keys()];

  return new Set(dates.filter(isFavorite));
});

const favorites = computed(() =>
  favoriteEntries(entries.value, (e) => isFavorite(e.entry_date)),
);

function openDay(date: string) {
  const query = { from: "calendar" };
  return router.push({ name: "phone-day", params: { date }, query });
}

// A day of the grid: three days from it, or its page past the columns' year.
function openColumns(date: string) {
  if (dayFromQuery(date, today.value) !== date) return openDay(date);

  view.value = "3";
  const day = date === today.value ? undefined : date;
  const query = { day, from: "month" };
  return router.push({ name: "phone-calendar", query });
}

function openNote(id: string) {
  return router.push({ name: "phone-note", params: { id } });
}
</script>

<template>
  <div class="phone-month">
    <div class="controls">
      <CalendarViewSwitch shown="month" />
    </div>
    <PhoneScreen :ready="loaded && loadError === null">
      <PhoneLoadFailure
        v-if="loadError !== null"
        :message="`The diary didn't load: ${loadError}`"
        :retry="loadEntries"
      />
      <p v-else-if="!loaded" class="note">Loading...</p>
      <template v-else>
        <EntrySearchList
          v-model:query="query"
          :entries="entries"
          @select="openDay"
          @select-note="openNote"
        />
        <template v-if="query.trim() === ''">
          <Section class="calendar">
            <CalendarMonth
              v-model:month="month"
              class="month"
              :entry-dates="entryDates"
              :favorite-dates="favoriteDates"
              @select="openColumns"
              @hold="toggleFavorite"
            />
          </Section>
          <Section title="Favorites">
            <PhoneEmptyNote v-if="favorites.length === 0">
              Hold a day above, or tap the rose by its date, to keep it here
            </PhoneEmptyNote>
            <PhoneEntryRow
              v-for="{ entry, line } in favorites"
              :key="entry.id"
              :entry="entry"
              :line="line"
              @open="openDay(entry.entry_date)"
            />
          </Section>
        </template>
      </template>
    </PhoneScreen>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-month {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  gap: 0.5rem;
}
.controls {
  display: flex;
  padding-inline: 0.75rem;

  .choice {
    width: 15rem;
  }
}
.calendar {
  margin-top: 1rem;
}
.month {
  padding-block: 0.5rem;
}
.note {
  @include p.screen-note;
}
</style>
