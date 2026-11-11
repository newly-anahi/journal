<script setup lang="ts">
import { Icon, IconButton } from "@journal/ui-common";
import { ChevronLeft, ChevronRight } from "lucide-vue-next";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  useTemplateRef,
  watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";

import type { PromptResponse } from "../api";
import {
  paramFromSlideIndex,
  slideIndexAt,
  slideIndexFromParam,
} from "../questionPager";
import PromptAnswer from "./PromptAnswer.vue";
import VoiceNotes from "./VoiceNotes.vue";

// Browsers without `scrollend` get a timeout after the last scroll event.
const SETTLE_FALLBACK_MS = 150;
const hasScrollEnd = "onscrollend" in window;

// One prompt response per screen in a native scroll-snap row. The route's
// `:index` follows the slide the row settles on, and a route change scrolls
// to its slide. Needs at least one response.
const props = defineProps<{
  responses: PromptResponse[];
  save: (id: string, text: string) => Promise<boolean>;
}>();

const route = useRoute();
const router = useRouter();
const pager = useTemplateRef("pager");
let settleTimer: ReturnType<typeof setTimeout> | undefined;

const total = computed(() => props.responses.length);
const current = computed(() =>
  slideIndexFromParam([route.params.index].flat().at(0), total.value),
);

// ============= Route -> scroll =============

function shownSlide(): number {
  const row = pager.value;
  if (!row) return 0;

  return slideIndexAt(row.scrollLeft, row.clientWidth, total.value);
}

function scrollToSlide(slide: number, behavior: "instant" | "smooth") {
  const row = pager.value;
  if (!row) return;

  row.scrollTo({ left: slide * row.clientWidth, behavior });
}

// Waits for the slides to render; a URL naming no slide (`/questions/99`) is
// rewritten to the one it was clamped to.
watch(
  [current, total],
  async () => {
    await nextTick();
    if (shownSlide() !== current.value) scrollToSlide(current.value, "instant");

    const param = [route.params.index].flat().at(0);
    if (param !== undefined && param !== paramFromSlideIndex(current.value)) {
      await goToSlide(current.value);
    }
  },
  { immediate: true, flush: "post" },
);

// ============= Scroll -> route =============

function goToSlide(slide: number) {
  return router.replace({
    name: "phone-questions",
    params: { ...route.params, index: paramFromSlideIndex(slide) },
  });
}

function settle() {
  clearTimeout(settleTimer);

  const slide = shownSlide();
  if (slide !== current.value) goToSlide(slide);
}

function onScroll() {
  if (hasScrollEnd) return;

  clearTimeout(settleTimer);
  settleTimer = setTimeout(settle, SETTLE_FALLBACK_MS);
}

onBeforeUnmount(() => clearTimeout(settleTimer));

// The buttons animate the scroll; the route follows once it settles.
function step(delta: number) {
  scrollToSlide(current.value + delta, "smooth");
}
</script>

<template>
  <div class="question-pager">
    <div
      ref="pager"
      class="slides"
      @scroll.passive="onScroll"
      @scrollend="settle"
    >
      <section
        v-for="item in responses"
        :key="item.id"
        class="slide"
        :aria-label="item.prompt_text"
      >
        <h2 class="prompt-text">{{ item.prompt_text }}</h2>
        <PromptAnswer
          class="slide-answer"
          :response="item.response"
          :save="(text) => save(item.id, text)"
        />
        <VoiceNotes :prompt-response-id="item.id" />
      </section>
    </div>
    <nav class="pager-bar" aria-label="Questions">
      <IconButton
        aria-label="Previous question"
        :disabled="current === 0"
        @click="step(-1)"
      >
        <Icon :icon="ChevronLeft" :size="20" />
      </IconButton>
      <div class="indicator">
        <span class="count">{{ current + 1 }} / {{ total }}</span>
        <ul class="dots">
          <li
            v-for="(item, slide) in responses"
            :key="item.id"
            class="dot"
            :class="{
              answered: item.response !== null,
              here: slide === current,
            }"
            :title="item.response !== null ? 'Answered' : 'Unanswered'"
          ></li>
        </ul>
      </div>
      <IconButton
        aria-label="Next question"
        :disabled="current === total - 1"
        @click="step(1)"
      >
        <Icon :icon="ChevronRight" :size="20" />
      </IconButton>
    </nav>
  </div>
</template>

<style scoped lang="scss">
.question-pager {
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
// Each slide scrolls on its own: a long prompt, or the keyboard shrinking the
// layout, never pushes the answer box out of reach.
.slide {
  flex: 0 0 100%;
  box-sizing: border-box;
  overflow-y: auto;
  padding: 1rem;
  scroll-snap-align: start;
  scroll-snap-stop: always;
}
.prompt-text {
  margin: 0 0 1rem;
  font-family: var(--font-serif);
  font-size: 1.25rem;
  line-height: 1.4;
  color: var(--color-text);
  overflow-wrap: anywhere;
}
.slide .slide-answer {
  min-height: 8rem;
}
.pager-bar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
  padding: 0.25rem 0.5rem;
  border-top: 1px solid var(--color-border);
  background: var(--color-surface);
}
.indicator {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  font-family: var(--font-sans);
}
.count {
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
.dots {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  justify-content: center;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dot {
  width: 0.5rem;
  height: 0.5rem;
  border: 1px solid var(--color-accent);
  border-radius: 50%;
  box-sizing: border-box;

  &.answered {
    background: var(--color-accent);
  }
  &.here {
    border-color: var(--color-accent-strong);
    outline: 1px solid var(--color-accent-strong);
    outline-offset: 1px;
  }
}
</style>
