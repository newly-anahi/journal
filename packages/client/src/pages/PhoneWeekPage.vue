<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from "vue";
import { useRoute } from "vue-router";

import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import PhoneSection from "../components/PhoneSection.vue";
import PhoneWeekAhead from "../components/PhoneWeekAhead.vue";
import PhoneWeekDone from "../components/PhoneWeekDone.vue";
import PhoneWeekHabits from "../components/PhoneWeekHabits.vue";
import PhoneWeekNote from "../components/PhoneWeekNote.vue";
import { useAction } from "../composables/useAction";
import { useEntries } from "../composables/useEntries";
import { useHabits } from "../composables/useHabits";
import { useKeptScroll } from "../composables/useKeptScroll";
import { useTasks } from "../composables/useTasks";
import { useToday } from "../composables/useToday";
import { useWeekNotes } from "../composables/useWeekNotes";
import { formatHeaderDay, formatShortWeekday } from "../dates";
import { weekOf } from "../habitWeek";
import { reviewedWeek, shiftWeek, weekStartOf } from "../weekReview";

// One week to look back on, then the next one to plan.
const route = useRoute();
const today = useToday();

// The week lives in the URL, so back and reload keep it.
const week = computed(() => reviewedWeek(route.query.week, today.value));
const isThisWeek = computed(() => week.value === weekStartOf(today.value));

// ============= Loading =============

const {
  loaded: entriesLoaded,
  loadError,
  loadEntries,
  findEntry,
} = useEntries();

const { loaded: habitsLoaded, loadHabits } = useHabits();
const habitsLoad = useAction();
if (!habitsLoaded.value) habitsLoad.attempt(loadHabits);

const { loaded: tasksLoaded, loadTasks } = useTasks();
const tasksLoad = useAction();
if (!tasksLoaded.value) tasksLoad.attempt(loadTasks);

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
const written = computed(() =>
  weekOf(week.value).filter((day) => findEntry(day) !== undefined),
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
    <p class="intro">See how the week went. Plan the next.</p>

    <PhoneSection v-if="showLastNote" title="You wanted to change">
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="notesFailure !== null"
          :message="`Your notes didn't load: ${notesFailure}`"
          @retry="notes.loadNotes"
        />
        <p v-else class="last-note">{{ lastNote }}</p>
      </template>
    </PhoneSection>

    <PhoneSection title="Habits">
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="habitsFailure !== null"
          :message="`Habits didn't load: ${habitsFailure}`"
          @retry="habitsLoad.attempt(loadHabits)"
        />
        <PhoneWeekHabits
          v-else-if="habitsLoaded"
          :week="week"
          :is-this-week="isThisWeek"
        />
      </template>
    </PhoneSection>

    <PhoneSection title="Todos done">
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="tasksFailure !== null"
          :message="`Todos didn't load: ${tasksFailure}`"
          @retry="tasksLoad.attempt(loadTasks)"
        />
        <PhoneWeekDone
          v-else-if="tasksLoaded"
          :key="week"
          :week="week"
          :is-this-week="isThisWeek"
        />
      </template>
    </PhoneSection>

    <PhoneSection title="Diary">
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="entriesFailure !== null"
          :message="`The diary didn't load: ${entriesFailure}`"
          @retry="loadEntries"
        />
        <template v-else-if="entriesLoaded">
          <p v-if="written.length === 0" class="empty">
            {{ isThisWeek ? "Nothing yet" : "Nothing" }}
          </p>
          <div v-else class="days">
            <RouterLink
              v-for="day in written"
              :key="day"
              :to="{
                name: 'phone-day',
                params: { date: day },
                query: { from: 'week' },
              }"
              :aria-label="formatHeaderDay(day, today)"
              class="link"
            >
              {{ formatShortWeekday(day) }}
            </RouterLink>
          </div>
        </template>
      </template>
    </PhoneSection>

    <PhoneSection title="What to change next week">
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="notesFailure !== null"
          :message="`Your notes didn't load: ${notesFailure}`"
          @retry="notes.loadNotes"
        />
        <PhoneWeekNote :key="week" :week-start="week" />
      </template>
    </PhoneSection>

    <PhoneSection v-if="isThisWeek" title="Coming up">
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="tasksFailure !== null"
          :message="`Todos didn't load: ${tasksFailure}`"
          @retry="tasksLoad.attempt(loadTasks)"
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
.intro {
  @include p.note;
  margin: 0;
  padding: 0.5rem 0.25rem 0;
}
.last-note {
  margin: 0;
  padding-block: 0.75rem;
  font-family: var(--font-serif);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.days {
  display: flex;
  flex-wrap: wrap;
  gap: 0 0.75rem;
}
.link {
  @include p.link;
}
.empty {
  @include p.note;
  margin: 0;
  padding-block: 0.75rem;
}
</style>
