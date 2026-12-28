<script setup lang="ts">
import { Button, useKeyboardOpen } from "@journal/ui-common";
import { computed, nextTick, useTemplateRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import PhoneQuestionSlide from "../components/PhoneQuestionSlide.vue";
import { usePhoneBack } from "../composables/usePhoneBack";
import { useSnapRow } from "../composables/useSnapRow";
import type { DayQuestionSet } from "../dayQuestions";
import { paramFromSlideIndex, slideIndexFromParam } from "../questionPager";

// One set's questions, one per screen in a native scroll-snap row. The route's
// `:index` follows the slide the row settles on, and a route change scrolls
// to its slide.
const props = defineProps<{
  set: DayQuestionSet | undefined;
}>();

const route = useRoute();
const router = useRouter();
const back = usePhoneBack();
const pager = useTemplateRef("pager");

const questions = computed(() => props.set?.questions ?? []);
const total = computed(() => questions.value.length);
const current = computed(() =>
  slideIndexFromParam([route.params.index].flat().at(0), total.value),
);

// ============= Scroll -> route =============

const { shownSlide, scrollToSlide, settle, onScroll } = useSnapRow(
  pager,
  total,
  (slide) => {
    if (slide !== current.value) goToSlide(slide);
  },
);

// ============= Route -> scroll =============

function goToSlide(slide: number) {
  // Not while the route is leaving.
  if (route.name !== "phone-question") return;

  return router.replace({
    name: "phone-question",
    params: { ...route.params, index: paramFromSlideIndex(slide) },
    query: route.query,
  });
}

watch(
  [current, total],
  async () => {
    await nextTick();
    if (total.value === 0) return;
    if (shownSlide() !== current.value) scrollToSlide(current.value, "instant");

    const param = [route.params.index].flat().at(0);
    if (param !== undefined && param !== paramFromSlideIndex(current.value)) {
      await goToSlide(current.value);
    }
  },
  { immediate: true, flush: "post" },
);

// A reload can put a question before the shown one: stay on the same question.
watch(
  () => questions.value.map((q) => q.key),
  (keys, oldKeys) => {
    const shownKey = oldKeys.at(current.value);
    const index = shownKey === undefined ? -1 : keys.indexOf(shownKey);
    if (index !== -1 && index !== current.value) goToSlide(index);
  },
);

const keyboardOpen = useKeyboardOpen();

// The buttons animate the scroll; the route follows once it settles.
function step(delta: number) {
  const slide = current.value + delta;
  // A keyboard that's up stays up, for the box coming.
  if (keyboardOpen.value) {
    const coming = pager.value?.children[slide];
    const box = coming?.querySelector<HTMLElement>("textarea.page");
    box?.focus({ preventScroll: true });
  }
  scrollToSlide(slide, "smooth");
}
</script>

<template>
  <div class="phone-question-page">
    <div
      ref="pager"
      class="slides"
      @scroll.passive="onScroll"
      @scrollend="settle"
    >
      <section
        v-for="(question, slide) in questions"
        :key="question.key"
        class="slide"
        :aria-label="question.text"
      >
        <PhoneQuestionSlide
          :set-name="set!.name"
          :question="question"
          :shown="slide === current"
        />
      </section>
    </div>
    <!-- A press would take the cursor, closing the keyboard. -->
    <div v-if="total > 0" class="steps">
      <Button v-if="current > 0" @mousedown.prevent @click="step(-1)">
        Previous
      </Button>
      <Button
        v-if="current < total - 1"
        variant="accent"
        class="next"
        @mousedown.prevent
        @click="step(1)"
      >
        Next
      </Button>
      <Button v-else variant="accent" class="next" @click="back">Done</Button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.phone-question-page {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.slides {
  flex: 1;
  display: flex;
  min-height: 0;
  overflow-x: auto;
  overflow-y: hidden;
  scroll-snap-type: x mandatory;
  overscroll-behavior-x: contain;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}
// Each slide scrolls on its own, so the keyboard never hides the answer box.
.slide {
  flex: 0 0 100%;
  box-sizing: border-box;
  overflow-y: auto;
  padding: 0 0.75rem 1.5rem;
  scroll-snap-align: start;
  scroll-snap-stop: always;
}
// Under the answers, so the keyboard lifts it.
.steps {
  display: flex;
  flex: none;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  border-top: 1px solid var(--color-border-soft);
}
.next {
  margin-left: auto;
}
</style>
