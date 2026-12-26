<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from "vue";
import { useRoute } from "vue-router";

import PhoneExport from "../components/PhoneExport.vue";
import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import PhoneSection from "../components/PhoneSection.vue";
import PhoneWeekAhead from "../components/PhoneWeekAhead.vue";
import PhoneWeekDays from "../components/PhoneWeekDays.vue";
import PhoneWeekHabits from "../components/PhoneWeekHabits.vue";
import PhoneWeekNote from "../components/PhoneWeekNote.vue";
import { useEntries } from "../composables/useEntries";
import { useHabits } from "../composables/useHabits";
import { useKeptScroll } from "../composables/useKeptScroll";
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

const scroller = useTemplateRef("scroller");
useKeptScroll(scroller);

watch(week, () => {
  if (scroller.value) scroller.value.scrollTop = 0;
});
</script>

<template>
  <div ref="scroller" class="phone-week">
    <PhoneSection v-if="showLastNote" title="You wanted to change">
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="notesFailure !== null"
          :message="`Your notes didn't load: ${notesFailure}`"
          :retry="notes.loadNotes"
        />
        <p v-else class="last-note">{{ lastNote }}</p>
      </template>
    </PhoneSection>

    <PhoneSection title="Habits">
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
    </PhoneSection>

    <PhoneSection title="Days">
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
    </PhoneSection>

    <PhoneSection title="What to change next week">
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="notesFailure !== null"
          :message="`Your notes didn't load: ${notesFailure}`"
          :retry="notes.loadNotes"
        />
        <PhoneWeekNote :key="week" :week-start="week" />
      </template>
    </PhoneSection>

    <PhoneExport
      v-if="ready"
      :key="week"
      label="Export this week"
      :range="{ kind: 'week', start: week }"
      :save="() => saveWeek(week)"
    />

    <PhoneSection v-if="isThisWeek" title="Coming up">
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="tasksFailure !== null"
          :message="`Todos didn't load: ${tasksFailure}`"
          :retry="() => tasksLoad.load(loadTasks)"
        />
        <PhoneWeekAhead v-else-if="tasksLoaded" :today="today" />
      </template>
    </PhoneSection>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-week {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 0.75rem 1.5rem;
  line-height: 1.4;
}
.last-note {
  margin: 0;
  padding-block: 0.75rem;
  font-family: var(--font-serif);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
