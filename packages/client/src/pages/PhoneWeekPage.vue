<script setup lang="ts">
import { Section } from "@journal/ui-common";
import { computed, ref, useTemplateRef, watch } from "vue";
import { useRoute } from "vue-router";

import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import PhoneWeekDays from "../components/PhoneWeekDays.vue";
import PhoneWeekHabits from "../components/PhoneWeekHabits.vue";
import PhoneWeekNote from "../components/PhoneWeekNote.vue";
import { useEntries } from "../composables/useEntries";
import { useHabits } from "../composables/useHabits";
import { useLoad } from "../composables/useLoad";
import { useTasks } from "../composables/useTasks";
import { useToday } from "../composables/useToday";
import { useWeekNotes } from "../composables/useWeekNotes";
import { weekFromQuery, shiftWeek, weekStartOf } from "../weekReview";

// A week: what to change after the one before, its habits, days and note.
// One to come has no habits and no note.
const route = useRoute();
const today = useToday();

// The week lives in the URL, so back and reload keep it.
const week = computed(() => weekFromQuery(route.query.week, today.value));
const thisWeek = computed(() => weekStartOf(today.value));
const isThisWeek = computed(() => week.value === thisWeek.value);
const isToCome = computed(() => week.value > thisWeek.value);

// ============= Loading =============

const { loaded: entriesLoaded, loadError, loadEntries } = useEntries();

const { loaded: habitsLoaded, loadHabits } = useHabits();
const habitsLoad = useLoad();
if (!habitsLoaded.value) habitsLoad.load(loadHabits);

const { loaded: tasksLoaded, loadTasks } = useTasks();
const tasksLoad = useLoad();
if (!tasksLoaded.value) tasksLoad.load(loadTasks);

const weekNotes = useWeekNotes();
weekNotes.loadWeekNotes();

const entriesFailure = computed(() =>
  entriesLoaded.value ? null : loadError.value,
);
const habitsFailure = computed(() =>
  habitsLoaded.value ? null : habitsLoad.error.value,
);
const tasksFailure = computed(() =>
  tasksLoaded.value ? null : tasksLoad.error.value,
);
const weekNotesFailure = computed(() =>
  weekNotes.loaded.value ? null : weekNotes.loadError.value,
);

const settled = computed(() => {
  const entriesSettled = entriesLoaded.value || entriesFailure.value !== null;
  const habitsSettled = habitsLoaded.value || habitsFailure.value !== null;
  const tasksSettled = tasksLoaded.value || tasksFailure.value !== null;
  const weekNotesSettled =
    weekNotes.loaded.value || weekNotesFailure.value !== null;

  return entriesSettled && habitsSettled && tasksSettled && weekNotesSettled;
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

const lastWeekNote = computed(() =>
  weekNotes.weekNoteOf(shiftWeek(week.value, -1)),
);
const showLastWeekNote = computed(
  () =>
    !ready.value ||
    weekNotesFailure.value !== null ||
    lastWeekNote.value.trim() !== "",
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
    <Section v-if="showLastWeekNote" title="You wanted to change">
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="weekNotesFailure !== null"
          :message="`The week's note didn't load: ${weekNotesFailure}`"
          :retry="weekNotes.loadWeekNotes"
        />
        <p v-else class="last-week-note">{{ lastWeekNote }}</p>
      </template>
    </Section>

    <Section v-if="!isToCome" title="Habits">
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

    <PhoneWeekNote
      v-if="!isToCome"
      :key="week"
      :week-start="week"
      :ready="ready"
    >
      <PhoneLoadFailure
        v-if="weekNotesFailure !== null"
        :message="`The week's note didn't load: ${weekNotesFailure}`"
        :retry="weekNotes.loadWeekNotes"
      />
    </PhoneWeekNote>
  </PhoneScreen>
</template>

<style scoped lang="scss">
// Padded and sized as next week's box, so one line sits centered.
.last-week-note {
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
