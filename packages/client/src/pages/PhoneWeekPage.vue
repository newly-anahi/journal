<script setup lang="ts">
import { Section } from "@journal/ui-common";
import { computed, ref, useTemplateRef, watch } from "vue";
import { useRoute } from "vue-router";

import ExportButton from "../components/ExportButton.vue";
import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import PhoneWeekAhead from "../components/PhoneWeekAhead.vue";
import PhoneWeekDays from "../components/PhoneWeekDays.vue";
import PhoneWeekHabits from "../components/PhoneWeekHabits.vue";
import PhoneWeekNote from "../components/PhoneWeekNote.vue";
import { useEntries } from "../composables/useEntries";
import { useHabits } from "../composables/useHabits";
import { useLoad } from "../composables/useLoad";
import { useTasks } from "../composables/useTasks";
import { useToday } from "../composables/useToday";
import { useWeekNotes } from "../composables/useWeekNotes";
import { saveWeek } from "../pageSave";
import { reviewedWeek, shiftWeek, weekStartOf } from "../weekReview";

// One week to look back on, then the next one to plan.
const route = useRoute();
const today = useToday();

// The week lives in the URL, so back and reload keep it.
const week = computed(() => reviewedWeek(route.query.week, today.value));
const isThisWeek = computed(() => week.value === weekStartOf(today.value));
// Read as the week is shown: at midnight an open todo dialog stays.
const plansAhead = ref(isThisWeek.value);
watch(week, () => (plansAhead.value = isThisWeek.value));

// ============= Loading =============

const { loaded: entriesLoaded, loadError, loadEntries } = useEntries();

const { loaded: habitsLoaded, loadHabits } = useHabits();
const habitsLoad = useLoad();
if (!habitsLoaded.value) habitsLoad.load(loadHabits);

const { loaded: tasksLoaded, loadTasks } = useTasks();
const tasksLoad = useLoad();
if (!tasksLoaded.value) tasksLoad.load(loadTasks);

const notes = useWeekNotes();
notes.loadNotes();

const entriesFailure = computed(() =>
  entriesLoaded.value ? null : loadError.value,
);
const habitsFailure = computed(() =>
  habitsLoaded.value ? null : habitsLoad.error.value,
);
const tasksFailure = computed(() =>
  tasksLoaded.value ? null : tasksLoad.error.value,
);
const notesFailure = computed(() =>
  notes.loaded.value ? null : notes.loadError.value,
);

const settled = computed(() => {
  const entriesSettled = entriesLoaded.value || entriesFailure.value !== null;
  const habitsSettled = habitsLoaded.value || habitsFailure.value !== null;
  const tasksSettled = tasksLoaded.value || tasksFailure.value !== null;
  const notesSettled = notes.loaded.value || notesFailure.value !== null;

  return entriesSettled && habitsSettled && tasksSettled && notesSettled;
});

// Once shown, never back to headings only.
const ready = ref(false);
watch(
  settled,
  (isSettled) => {
    if (isSettled) ready.value = true;
  },
  { immediate: true },
);

// ============= The week =============

const lastNote = computed(() => notes.noteOf(shiftWeek(week.value, -1)));
const showLastNote = computed(
  () =>
    !ready.value || notesFailure.value !== null || lastNote.value.trim() !== "",
);

// ============= Scroll =============

const screen = useTemplateRef("screen");

watch(week, () => {
  const scroller = screen.value?.scroller;
  if (scroller) scroller.scrollTop = 0;
});
</script>

<template>
  <PhoneScreen ref="screen" class="phone-week" :ready="ready">
    <Section v-if="showLastNote" title="You wanted to change">
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="notesFailure !== null"
          :message="`Your notes didn't load: ${notesFailure}`"
          :retry="notes.loadNotes"
        />
        <p v-else class="last-note">{{ lastNote }}</p>
      </template>
    </Section>

    <Section title="Habits">
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="habitsFailure !== null"
          :message="`Habits didn't load: ${habitsFailure}`"
          :retry="() => habitsLoad.load(loadHabits)"
        />
        <PhoneWeekHabits
          v-else-if="habitsLoaded"
          :week="week"
          :is-this-week="isThisWeek"
          :today="today"
        />
      </template>
    </Section>

    <Section title="Days">
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="tasksFailure !== null"
          :message="`Todos didn't load: ${tasksFailure}`"
          :retry="() => tasksLoad.load(loadTasks)"
        />
        <PhoneLoadFailure
          v-if="entriesFailure !== null"
          :message="`The diary didn't load: ${entriesFailure}`"
          :retry="loadEntries"
        />
        <PhoneWeekDays :week="week" :today="today" />
      </template>
    </Section>

    <PhoneWeekNote :key="week" :week-start="week" :ready="ready">
      <PhoneLoadFailure
        v-if="notesFailure !== null"
        :message="`Your notes didn't load: ${notesFailure}`"
        :retry="notes.loadNotes"
      />
    </PhoneWeekNote>

    <Section v-if="plansAhead" title="Next 7 days">
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="tasksFailure !== null"
          :message="`Todos didn't load: ${tasksFailure}`"
          :retry="() => tasksLoad.load(loadTasks)"
        />
        <PhoneWeekAhead v-else-if="tasksLoaded" :today="today" />
      </template>
    </Section>

    <ExportButton
      v-if="ready"
      :key="week"
      label="Export this week"
      :range="{ kind: 'week', start: week }"
      :save="() => saveWeek(week)"
    />
  </PhoneScreen>
</template>

<style scoped lang="scss">
.export-button {
  margin-top: 1rem;
}
// Padded and sized as next week's box, so one line sits centered.
.last-note {
  display: flex;
  align-items: center;
  min-height: 48px;
  margin: 0;
  padding-block: 0.75rem;
  font-family: var(--font-serif);
  font-size: 1.0625rem;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
