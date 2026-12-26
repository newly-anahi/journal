<script setup lang="ts">
import { DateTime } from "luxon";
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import type { Habit, Lesson, Task } from "../api";
import FavoriteMark from "../components/FavoriteMark.vue";
import HabitDialog from "../components/HabitDialog.vue";
import PhoneAddSet from "../components/PhoneAddSet.vue";
import PhoneDayDiary from "../components/PhoneDayDiary.vue";
import PhoneDayQuestions from "../components/PhoneDayQuestions.vue";
import PhoneHabitRow from "../components/PhoneHabitRow.vue";
import PhoneLessonDialog from "../components/PhoneLessonDialog.vue";
import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import PhoneNewTodoRow from "../components/PhoneNewTodoRow.vue";
import PhonePageDialog from "../components/PhonePageDialog.vue";
import PhoneSection from "../components/PhoneSection.vue";
import PhoneTodoDialog from "../components/PhoneTodoDialog.vue";
import PhoneTodoRow from "../components/PhoneTodoRow.vue";
import { onAppReturn } from "../composables/useAppReturn";
import { useDateParam } from "../composables/useDateParam";
import {
  isFavorite,
  toggleFavorite,
  useEntries,
} from "../composables/useEntries";
import { useHabits } from "../composables/useHabits";
import { useLessons } from "../composables/useLessons";
import { useLoad } from "../composables/useLoad";
import { shownSetDays, usePromptBank } from "../composables/usePromptBank";
import { usePromptResponses } from "../composables/usePromptResponses";
import { provideRecordings } from "../composables/useRecordings";
import { useTasks } from "../composables/useTasks";
import { dayHabits } from "../dayHabits";
import { dayQuestions } from "../dayQuestions";
import { dayTodos } from "../dayTodos";
import { lessonOf } from "../lessons";
import { onThisDay } from "../onThisDay";
import { sortHabits } from "../sort";
import PhoneQuestionPage from "./PhoneQuestionPage.vue";

// One day, keyed by date. A question opens over it, so the day stays as it was.
const route = useRoute();
const router = useRouter();
const date = useDateParam().value;
// Read once: at midnight only the header changes.
const today = DateTime.now().toISODate();
const isToday = date === today;
const isQuestion = computed(() => route.name === "phone-question");

const { entries, loaded, loadError, loadEntries, findEntry } = useEntries();
const entry = computed(() => findEntry(date));
const entryId = computed(() => entry.value?.id);

// ============= To do =============

const { tasks, loaded: tasksLoaded, loadTasks } = useTasks();
const tasksLoad = useLoad();
if (!tasksLoaded.value) tasksLoad.load(loadTasks);

const tasksFailure = computed(() =>
  tasksLoaded.value ? null : tasksLoad.error.value,
);
const todos = computed(() => dayTodos(tasks.value, date, today));
const isListed = (id: string) => todos.value.some((row) => row.task.id === id);
// The todo as opened: one deleted meanwhile keeps its dialog.
const opened = ref<Task | null>(null);

// ============= Habits =============

const { habits, loaded: habitsLoaded, loadHabits } = useHabits();
const habitsLoad = useLoad();
if (!habitsLoaded.value) habitsLoad.load(loadHabits);

const habitsFailure = computed(() =>
  habitsLoaded.value ? null : habitsLoad.error.value,
);
const habitRows = computed(() =>
  dayHabits(sortHabits(habits.value), date, today),
);
const hasActiveHabit = computed(() => habits.value.some((h) => h.active));
const addingHabit = ref(false);
// The habit as opened: one deleted meanwhile keeps its dialog.
const openedHabit = ref<Habit | null>(null);

// ============= Questions and diary =============

const recordings = provideRecordings(entryId);
const responses = usePromptResponses(entryId);
const bank = usePromptBank();
const bankSettled = ref(false);
bank.loadPromptBank().then(() => {
  bankSettled.value = true;
});

// The bank first: answers newer than it could be of a set it lacks.
onAppReturn(async () => {
  await bank.loadPromptBank();
  if (responses.loaded.value) await responses.reload();
  else await responses.retryLoad();
});
onAppReturn(async () => {
  if (recordings.loaded.value) await recordings.reload();
  else await recordings.retryLoad();
});

// Without the answers a box would look empty over a stored one.
const questionsFailure = computed(() => {
  if (!bank.loaded.value && bank.error.value !== null) return bank.error.value;
  if (!loaded.value) return loadError.value;
  if (entryId.value === undefined || responses.loaded.value) return null;

  return responses.loadError.value;
});

// After a failure the questions wait for all their rows show, else one already
// answered looks empty while the rest is on its way.
const hasQuestionData = computed(() => {
  if (!bank.loaded.value || !loaded.value) return false;
  if (entryId.value === undefined) return true;

  const hasClips =
    recordings.loaded.value || recordings.loadError.value !== null;
  return responses.loaded.value && hasClips;
});
const isHeld = ref(false);
watch(
  [questionsFailure, hasQuestionData],
  ([failure, hasData]) => {
    if (failure !== null) isHeld.value = true;
    else if (hasData) isHeld.value = false;
  },
  { immediate: true },
);
// Once open, a question stays: its box keeps what it never showed.
const questionShown = ref(false);
// A failed load refuses only a question not open yet.
const isRefused = computed(
  () => questionsFailure.value !== null && !questionShown.value,
);

const questions = computed(() => {
  if (!bank.loaded.value || isRefused.value) return { sets: [], others: [] };

  const unsent = recordings.unsentRecordings.value.map((clip) => clip.target);
  return dayQuestions(responses.responses.value, bank.bank.value, date, unsent);
});
// Whether no set has a weekday picked, so none shows by itself.
const isDayless = computed(() =>
  bank.bank.value.every((set) => shownSetDays(set).length === 0),
);
// A set with no questions has none to open.
const openSet = computed(() => {
  const { sets, others } = questions.value;

  // One of the others can be open: nothing of it is stored yet.
  return [...sets, ...others].find(
    (set) => set.id === route.params.set && set.questions.length > 0,
  );
});

// A question with no set to show, like an old link: the day, with its header.
const isSetGone = computed(() => {
  if (!isQuestion.value || !ready.value) return false;
  if (isRefused.value) return true;

  return bank.loaded.value && openSet.value === undefined;
});

async function retryQuestions() {
  if (!loaded.value) await loadEntries();
  await bank.loadPromptBank();
  await responses.retryLoad();
}

const diaryFailure = computed(() => (loaded.value ? null : loadError.value));
const pastDays = computed(() => {
  const entryDates = entries.value.map((e) => e.entry_date);
  return onThisDay(entryDates, date);
});

// The page whose options are open. By id: a move takes it off this date.
const optionsId = ref<string | null>(null);
const options = computed(() =>
  entries.value.find((e) => e.id === optionsId.value),
);

// ============= Lesson =============

const { lessons, loaded: lessonsLoaded, loadLessons } = useLessons();
const lessonsLoad = useLoad();
if (!lessonsLoaded.value) lessonsLoad.load(loadLessons);

// Set as the day first shows: a later line would push the diary down.
const showsLesson = ref(false);
const lesson = computed(() =>
  showsLesson.value ? lessonOf(date, lessons.value) : undefined,
);
// The lesson as opened: one deleted meanwhile keeps its dialog.
const openedLesson = ref<Lesson | null>(null);

// ============= First load =============

const settled = computed(() => {
  const todosSettled = tasksLoaded.value || tasksFailure.value !== null;
  const habitsSettled = habitsLoaded.value || habitsFailure.value !== null;

  const hasAnswers = entryId.value === undefined || responses.loaded.value;
  const questionsSettled =
    bankSettled.value &&
    (questionsFailure.value !== null || (loaded.value && hasAnswers));

  const hasClips =
    entryId.value === undefined ||
    recordings.loaded.value ||
    recordings.loadError.value !== null;
  const diarySettled =
    diaryFailure.value !== null || (loaded.value && hasClips);

  const lessonsSettled =
    lessonsLoaded.value || lessonsLoad.error.value !== null;

  return (
    todosSettled &&
    habitsSettled &&
    questionsSettled &&
    diarySettled &&
    lessonsSettled
  );
});

// Once shown, never back to headings only.
const ready = ref(false);
watch(
  settled,
  (isSettled) => {
    if (!isSettled || ready.value) return;

    showsLesson.value = lessonsLoaded.value;
    ready.value = true;
  },
  { immediate: true },
);

watch(isQuestion, (question) => {
  if (!question) questionShown.value = false;
});
watch(
  () => isQuestion.value && ready.value && openSet.value !== undefined,
  (isShown) => {
    if (isShown) questionShown.value = true;
  },
  { immediate: true },
);

watch(
  isSetGone,
  (gone) => {
    if (!gone) return;

    router.replace({
      name: "phone-day",
      params: { date },
      query: route.query,
    });
  },
  { immediate: true },
);

// A past day with no todos has no To do part, once that's known.
const showTodos = computed(
  () =>
    isToday ||
    !ready.value ||
    todos.value.length > 0 ||
    tasksFailure.value !== null,
);

// ============= Scroll =============

const scroller = useTemplateRef("scroller");
let scrollTop = 0;

function onScroll() {
  if (!isQuestion.value) scrollTop = scroller.value?.scrollTop ?? 0;
}

watch(isQuestion, async (question) => {
  if (question) return;

  await nextTick();
  if (scroller.value) scroller.value.scrollTop = scrollTop;
});
</script>

<template>
  <div class="phone-day">
    <PhoneQuestionPage
      v-if="isQuestion && ready"
      :key="String(route.params.set)"
      :date="date"
      :today="today"
      :set="openSet"
    />
    <div
      v-show="!isQuestion || !ready"
      ref="scroller"
      class="day"
      @scroll.passive="onScroll"
    >
      <PhoneSection v-if="showTodos" title="To do">
        <template v-if="isToday" #link>
          <RouterLink :to="{ name: 'phone-lists' }" class="link" replace>
            All todos
          </RouterLink>
        </template>
        <template v-if="ready">
          <PhoneLoadFailure
            v-if="tasksFailure !== null"
            :message="`Todos didn't load: ${tasksFailure}`"
            :retry="() => tasksLoad.load(loadTasks)"
          />
          <template v-else>
            <PhoneTodoRow
              v-for="row in todos"
              :key="row.task.id"
              :task="row.task"
              :date="date"
              :note="row.note"
              @open="opened = row.task"
            />
            <PhoneNewTodoRow v-if="isToday" :is-listed="isListed" />
          </template>
        </template>
      </PhoneSection>

      <PhoneSection title="Habits">
        <template v-if="isToday" #link>
          <RouterLink
            :to="{ name: 'phone-lists', query: { list: 'habits' } }"
            class="link"
            replace
          >
            All habits
          </RouterLink>
        </template>
        <template v-if="ready">
          <PhoneLoadFailure
            v-if="habitsFailure !== null"
            :message="`Habits didn't load: ${habitsFailure}`"
            :retry="() => habitsLoad.load(loadHabits)"
          />
          <button
            v-else-if="habitRows.length === 0 && !hasActiveHabit"
            type="button"
            class="add-habit"
            @click="addingHabit = true"
          >
            Add a habit
          </button>
          <p v-else-if="habitRows.length === 0" class="empty">
            All done this week
          </p>
          <template v-else>
            <PhoneHabitRow
              v-for="row in habitRows"
              :key="row.habit.id"
              :habit="row.habit"
              :date="date"
              :done="row.done"
              :note="row.note"
              @open="openedHabit = row.habit"
            />
          </template>
        </template>
      </PhoneSection>

      <PhoneSection title="Questions">
        <template v-if="isToday" #link>
          <RouterLink
            :to="{ name: 'phone-lists', query: { list: 'questions' } }"
            class="link"
            replace
          >
            All questions
          </RouterLink>
        </template>
        <template v-if="ready">
          <PhoneLoadFailure
            v-if="isHeld"
            :message="
              questionsFailure === null
                ? 'Loading...'
                : `Questions didn't load: ${questionsFailure}`
            "
            :retry="retryQuestions"
          />
          <PhoneAddSet
            v-else-if="
              questions.sets.length === 0 && questions.others.length === 0
            "
          />
          <PhoneDayQuestions
            v-else
            :date="date"
            :sets="questions.sets"
            :others="questions.others"
            :dayless="isDayless"
          />
        </template>
      </PhoneSection>

      <button
        v-if="ready && lesson"
        type="button"
        class="lesson"
        @click="openedLesson = lesson"
      >
        {{ lesson.text }}
      </button>

      <PhoneSection title="Diary">
        <template #link>
          <!-- Always as tall as its buttons, so none moves the diary. -->
          <div class="diary-actions">
            <template v-if="ready && entry">
              <button type="button" class="link" @click="optionsId = entry.id">
                Page options
              </button>
              <button
                type="button"
                class="favorite"
                aria-label="Favorite day"
                :aria-pressed="isFavorite(entry)"
                @click="toggleFavorite(entry)"
              >
                <FavoriteMark :filled="isFavorite(entry)" :size="22" />
              </button>
            </template>
          </div>
        </template>
        <template v-if="ready">
          <PhoneLoadFailure
            v-if="diaryFailure !== null"
            :message="`The diary didn't load: ${diaryFailure}`"
            :retry="loadEntries"
          />
          <!-- Options open stops a recording, so it saves first. -->
          <PhoneDayDiary
            v-else
            :date="date"
            :shown="!isQuestion && options === undefined"
          />
        </template>
      </PhoneSection>

      <p v-if="ready && pastDays.length > 0" class="on-this-day">
        <span>On this day:</span>
        <RouterLink
          v-for="past in pastDays"
          :key="past.date"
          :to="{
            name: 'phone-day',
            params: { date: past.date },
            query: route.query,
          }"
          class="link"
        >
          {{ past.label }}
        </RouterLink>
      </p>
    </div>

    <PhoneTodoDialog
      v-if="opened"
      :key="opened.id"
      :task="opened"
      @close="opened = null"
    />
    <HabitDialog v-if="addingHabit" @close="addingHabit = false" />
    <HabitDialog
      v-if="openedHabit"
      :key="openedHabit.id"
      :habit="openedHabit"
      show-block-time
      show-weeks
      @close="openedHabit = null"
    />
    <PhoneLessonDialog
      v-if="openedLesson"
      :key="openedLesson.id"
      :lesson="openedLesson"
      @close="openedLesson = null"
    />
    <PhonePageDialog
      v-if="options"
      :key="options.id"
      :entry="options"
      @close="optionsId = null"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-day {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.day {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 0.75rem 1.5rem;
  line-height: 1.4;
}
.link {
  @include p.link;
}
.diary-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 44px;
}
.favorite {
  @include p.link;
  justify-content: center;
}
.add-habit {
  @include p.link;
  width: 100%;
}
.empty {
  @include p.note;
  margin: 0;
  padding-block: 0.75rem;
}
.lesson {
  @include p.bare;
  display: block;
  width: 100%;
  min-height: 48px;
  margin-top: 1rem;
  padding-inline: 0.25rem;
  color: var(--color-text-muted);
  font-family: var(--font-serif);
  font-style: italic;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.on-this-day {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 0.75rem;
  margin: 0.5rem 0 0;
  padding-inline: 0.25rem;
  color: var(--color-text-muted);
  font-size: 0.875rem;
}
</style>
