<script setup lang="ts">
import { Chip } from "@journal/ui-common";
import { computed, ref, useTemplateRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import {
  currentMonth,
  favoriteEntries,
  monthEntries,
  readMonthParam,
} from "../calendarMonth";
import CalendarMonth from "../components/CalendarMonth.vue";
import EntrySearchList from "../components/EntrySearchList.vue";
import PhoneEntryRow from "../components/PhoneEntryRow.vue";
import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import {
  isFavorite,
  toggleFavorite,
  useEntries,
} from "../composables/useEntries";
import { useKeptScroll } from "../composables/useKeptScroll";

const route = useRoute();
const router = useRouter();
const { entries, loaded, loadError, loadEntries, findEntry } = useEntries();

// The query, month and list live in the URL (`?q=walk&month=2026-12`,
// `?list=favorites`), so Back from a day brings them back.
function replaceQuery(next: { q?: string; month?: string; list?: string }) {
  router.replace({ name: "phone-past", query: { ...route.query, ...next } });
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
// The Past tab, tapped again, clears it.
watch(
  () => route.query.q,
  (q) => {
    if (route.name === "phone-past" && q === undefined) typed.value = "";
  },
);

const month = computed({
  get: () => readMonthParam(route.query.month) ?? currentMonth(),
  set: (next: string) => replaceQuery({ month: next }),
});

const entryDates = computed(
  () => new Set(entries.value.map((e) => e.entry_date)),
);

const favoriteDates = computed(
  () => new Set(entries.value.filter(isFavorite).map((e) => e.entry_date)),
);

const showsFavorites = computed(() => route.query.list === "favorites");
const listed = computed(() => {
  if (showsFavorites.value) {
    return favoriteEntries(entries.value, isFavorite);
  }

  return monthEntries(entries.value, month.value);
});
const emptyText = computed(() =>
  showsFavorites.value
    ? "Hold a day in the calendar, or tap the flower on it, to keep it here"
    : "Nothing written this month",
);

function hold(date: string) {
  const entry = findEntry(date);
  if (entry) toggleFavorite(entry);
}

function openDay(date: string) {
  const query = { from: "past" };
  return router.push({ name: "phone-day", params: { date }, query });
}

const scroller = useTemplateRef("scroller");
useKeptScroll(scroller);
</script>

<template>
  <div ref="scroller" class="phone-past">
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
      />
      <template v-if="query.trim() === ''">
        <div class="month">
          <CalendarMonth
            v-model:month="month"
            :entry-dates="entryDates"
            :favorite-dates="favoriteDates"
            @select="openDay"
            @hold="hold"
          />
        </div>
        <div class="switch" role="group" aria-label="Days listed">
          <Chip
            :active="!showsFavorites"
            :aria-pressed="!showsFavorites"
            @click="replaceQuery({ list: undefined })"
          >
            This month
          </Chip>
          <Chip
            :active="showsFavorites"
            :aria-pressed="showsFavorites"
            @click="replaceQuery({ list: 'favorites' })"
          >
            Favorites
          </Chip>
        </div>
        <div class="days">
          <p v-if="listed.length === 0" class="empty">{{ emptyText }}</p>
          <PhoneEntryRow
            v-for="{ entry, line } in listed"
            :key="entry.id"
            :entry="entry"
            :line="line"
            @open="openDay(entry.entry_date)"
          />
        </div>
      </template>
    </template>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-past {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-height: 0;
  overflow-y: auto;
  padding: 0.5rem 0.75rem 1.5rem;
}
.month,
.days {
  @include p.card;
}
.month {
  padding-block: 0.5rem;
}
.switch {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
}
.days > :not(:last-child) {
  border-bottom: 1px solid var(--color-border-soft);
}
.empty {
  @include p.note;
  margin: 0;
  padding-block: 0.75rem;
}
.note {
  @include p.note;
  margin: 0;
}
</style>
