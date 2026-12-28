<script setup lang="ts">
import { IconButton, ListRow, Section } from "@journal/ui-common";
import { DateTime } from "luxon";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  useTemplateRef,
  watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";

import type { Lesson } from "../api";
import PhoneAddSet from "../components/PhoneAddSet.vue";
import PhoneDayBucket from "../components/PhoneDayBucket.vue";
import PhoneDayDiary from "../components/PhoneDayDiary.vue";
import PhoneDayHabits from "../components/PhoneDayHabits.vue";
import PhoneDayName from "../components/PhoneDayName.vue";
import PhoneDayNext from "../components/PhoneDayNext.vue";
import PhoneDayQuestions from "../components/PhoneDayQuestions.vue";
import PhoneDaySection from "../components/PhoneDaySection.vue";
import PhoneDayTodos from "../components/PhoneDayTodos.vue";
import PhoneLessonDialog from "../components/PhoneLessonDialog.vue";
import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import RoseIcon from "../components/RoseIcon.vue";
import { onAppReturn } from "../composables/useAppReturn";
import { useDateParam } from "../composables/useDateParam";
import {
  isFavorite,
  isWritten,
  toggleFavorite,
  useEntries,
} from "../composables/useEntries";
import { useLessons } from "../composables/useLessons";
import { useLoad } from "../composables/useLoad";
import { useTappedPlace } from "../composables/useNotificationTap";
import { providePhotos } from "../composables/usePhotos";
import { usePromptBank } from "../composables/usePromptBank";
import { usePromptResponses } from "../composables/usePromptResponses";
import { provideRecordings } from "../composables/useRecordings";
import { dayQuestions } from "../dayQuestions";
import { diaryStrip } from "../dayText";
import { loadAhead } from "../loadAhead";
import { lessonOf } from "../lessons";
import { onThisDay } from "../onThisDay";
import PhoneQuestionPage from "./PhoneQuestionPage.vue";

// A faster load says nothing, so the word never flashes.
const LOADING_AFTER_MS = 400;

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

// ============= Sections =============

// Each section loads on its own, and says once it's in or failed.
// Only today has a next thing.
const nextSettled = ref(!isToday);
const todosSettled = ref(false);
const habitsSettled = ref(false);
const bucketSettled = ref(false);

// ============= Questions, diary and photos =============

const recordings = provideRecordings(entryId);
const photos = providePhotos(entryId, diaryStrip(date));
const responses = usePromptResponses(entryId);
const bank = usePromptBank();
// A bank already in memory is loaded again behind the day.
const bankSettled = ref(bank.loaded.value);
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
onAppReturn(async () => {
  if (photos.loaded.value) await photos.reload();
  else await photos.retryLoad();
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
  const written = entries.value.filter(isWritten);
  return onThisDay(
    written.map((e) => e.entry_date),
    date,
  );
});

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

  // The list alone: each square holds its place while its image loads.
  const hasPhotos =
    entryId.value === undefined ||
    photos.loaded.value ||
    photos.loadError.value !== null;
  const photosSettled =
    diaryFailure.value !== null || (loaded.value && hasPhotos);

  const lessonsSettled =
    lessonsLoaded.value || lessonsLoad.error.value !== null;

  return (
    nextSettled.value &&
    todosSettled.value &&
    habitsSettled.value &&
    bucketSettled.value &&
    questionsSettled &&
    diarySettled &&
    photosSettled &&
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
    loadAhead({ date, today });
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

const isSlow = ref(false);
const slowTimer = setTimeout(() => (isSlow.value = true), LOADING_AFTER_MS);
onBeforeUnmount(() => clearTimeout(slowTimer));

// ============= Scroll =============

const screen = useTemplateRef("screen");
let scrollTop = 0;

function onScroll() {
  if (!isQuestion.value) scrollTop = screen.value?.scroller?.scrollTop ?? 0;
}

watch(isQuestion, async (question) => {
  if (question) return;

  await nextTick();
  const scroller = screen.value?.scroller;
  if (scroller) scroller.scrollTop = scrollTop;
});

// ============= A tapped notification =============

const { todayRow } = useTappedPlace();

// After the scroll above, so it stays where the tap put it.
watch(
  [todayRow, ready, isQuestion],
  async () => {
    const row = todayRow.value;
    if (row === null || !ready.value || isQuestion.value) return;
    // Another day's screen leaves it for today's.
    if (date !== DateTime.now().toISODate()) return;

    todayRow.value = null;
    await nextTick();

    const isSection = "section" in row;
    const selector = isSection
      ? `.phone-day-${row.section}`
      : `[data-todo="${row.todoId}"]`;
    const target = screen.value?.scroller?.querySelector(selector);
    target?.scrollIntoView({ block: isSection ? "start" : "center" });
  },
  { immediate: true, flush: "post" },
);
</script>

<template>
  <div class="phone-day">
    <Teleport v-if="!isQuestion" defer to="#phone-bar-slot">
      <IconButton
        aria-label="Favorite day"
        :aria-pressed="isFavorite(date)"
        :disabled="!loaded"
        @click="toggleFavorite(date)"
      >
        <RoseIcon
          :name="isFavorite(date) ? 'rose' : 'rose-outline'"
          :size="22"
          :class="{ favorite: isFavorite(date) }"
        />
      </IconButton>
    </Teleport>
    <PhoneQuestionPage
      v-if="isQuestion && ready"
      :key="String(route.params.set)"
      :set="openSet"
    />
    <PhoneScreen
      v-show="!isQuestion || !ready"
      ref="screen"
      class="day"
      :ready="ready"
      @scroll.passive="onScroll"
    >
      <div class="day-name">
        <PhoneDayName :date="date" />
        <!-- Over the name's row, so nothing moves when it goes. -->
        <p v-if="!ready && isSlow" class="loading" role="status">Loading...</p>
      </div>
      <PhoneDayNext
        v-if="isToday"
        :date="date"
        :ready="ready"
        @settled="nextSettled = true"
      />
      <PhoneDayTodos
        :date="date"
        :today="today"
        :ready="ready"
        @settled="todosSettled = true"
      />
      <PhoneDayHabits
        :date="date"
        :today="today"
        :ready="ready"
        @settled="habitsSettled = true"
      />
      <PhoneDayBucket
        :date="date"
        :today="today"
        :ready="ready"
        @settled="bucketSettled = true"
      />

      <PhoneDaySection
        title="Questions"
        all="All questions"
        list="questions"
        :is-today="isToday"
        :ready="ready"
        :is-empty="false"
        :failure="
          !isHeld
            ? null
            : questionsFailure === null
              ? 'Loading...'
              : `Questions didn't load: ${questionsFailure}`
        "
        :retry="retryQuestions"
      >
        <PhoneAddSet
          v-if="questions.sets.length === 0 && questions.others.length === 0"
        />
        <PhoneDayQuestions
          v-else
          :date="date"
          :sets="questions.sets"
          :others="questions.others"
        />
      </PhoneDaySection>

      <Section v-if="ready && lesson" class="lesson">
        <ListRow opens @open="openedLesson = lesson">
          <template #start>
            <RoseIcon name="sprig" :size="20" class="sprig" />
          </template>
          <span class="lesson-text">{{ lesson.text }}</span>
        </ListRow>
      </Section>

      <Section title="Diary">
        <template v-if="ready">
          <PhoneLoadFailure
            v-if="diaryFailure !== null"
            :message="`The diary didn't load: ${diaryFailure}`"
            :retry="loadEntries"
          />
          <PhoneDayDiary v-else :date="date" :shown="!isQuestion" />
        </template>
      </Section>

      <p v-if="ready && pastDays.length > 0" class="on-this-day">
        <span>On this day:</span>
        <RouterLink
          v-for="past in pastDays"
          :key="past.date"
          :to="{
            name: 'phone-day',
            params: { date: past.date },
            query: { from: 'day' },
          }"
          class="link"
        >
          {{ past.label }}
        </RouterLink>
      </p>
    </PhoneScreen>

    <PhoneLessonDialog
      v-if="openedLesson"
      :key="openedLesson.id"
      :lesson="openedLesson"
      @close="openedLesson = null"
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
.link {
  @include p.link;
}
.lesson {
  margin-top: 1rem;
}
.lesson-text {
  font-family: var(--font-serif);
  white-space: pre-wrap;
}
.favorite {
  color: var(--color-special);
}
.sprig {
  color: var(--color-flower);
}
.day-name {
  position: relative;
}
.loading {
  @include p.note;
  position: absolute;
  top: 0;
  right: 0.25rem;
  display: flex;
  align-items: center;
  height: 44px;
  margin: 0;
  pointer-events: none;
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
