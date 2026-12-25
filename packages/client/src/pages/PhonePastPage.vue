<script setup lang="ts">
import { Alert, Button } from "@journal/ui-common";
import { computed, onMounted, ref, useTemplateRef, watch } from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";

import { currentMonth, readMonthParam } from "../calendarMonth";
import CalendarMonth from "../components/CalendarMonth.vue";
import EntrySearchList from "../components/EntrySearchList.vue";
import { useEntries } from "../composables/useEntries";

const route = useRoute();
const router = useRouter();
const { entries, loaded, loadError, loadEntries } = useEntries();

// The query and month live in the URL (`?q=walk&month=2026-12`), so Back from
// a day brings them back.
function replaceQuery(next: { q?: string; month?: string }) {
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

function openDay(date: string) {
  const query = { from: "past" };
  return router.push({ name: "phone-day", params: { date }, query });
}

// The router restores no scroll inside the layout: kept on the history entry.
const scroller = useTemplateRef("scroller");

onBeforeRouteLeave((to) => {
  if (to.name !== "phone-day") return;

  const pastScroll = scroller.value?.scrollTop ?? 0;
  window.history.replaceState({ ...window.history.state, pastScroll }, "");
});

onMounted(() => {
  const saved: unknown = window.history.state?.pastScroll;
  if (scroller.value && typeof saved === "number") {
    scroller.value.scrollTop = saved;
  }
});
</script>

<template>
  <div ref="scroller" class="phone-past">
    <div v-if="loadError !== null" class="load-error">
      <Alert>{{ loadError }}</Alert>
      <Button @click="loadEntries">Try again</Button>
    </div>
    <p v-else-if="!loaded" class="note">Loading…</p>
    <template v-else>
      <EntrySearchList
        v-model:query="query"
        :entries="entries"
        @select="openDay"
      />
      <div v-if="query.trim() === ''" class="month">
        <CalendarMonth
          v-model:month="month"
          :entry-dates="entryDates"
          @select="openDay"
        />
      </div>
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
.month {
  @include p.card;
  padding-block: 0.5rem;
}
.load-error {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  align-items: center;
}
.note {
  @include p.note;
  margin: 0;
}
</style>
