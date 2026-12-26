<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import type { Lesson } from "../api";
import { useLessons } from "../composables/useLessons";
import { useLoad } from "../composables/useLoad";
import { sortNewestFirst } from "../sort";
import PhoneAddRow from "./PhoneAddRow.vue";
import PhoneLessonDialog from "./PhoneLessonDialog.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";

const { lessons, loaded, loadLessons } = useLessons();
const { error: loadError, load } = useLoad();

onMounted(() => {
  if (!loaded.value) load(loadLessons);
});

const sorted = computed(() => sortNewestFirst(lessons.value));

// Whether the dialog for a new lesson is open.
const adding = ref(false);
// The lesson as opened: one deleted meanwhile keeps its dialog.
const opened = ref<Lesson | null>(null);
</script>

<template>
  <div class="phone-lesson-list">
    <PhoneLoadFailure
      v-if="!loaded && loadError !== null"
      :message="`The list didn't load: ${loadError}`"
      :retry="() => load(loadLessons)"
    />
    <p v-else-if="!loaded" class="note">Loading...</p>
    <template v-else>
      <div class="card">
        <PhoneAddRow label="Add a lesson" @add="adding = true" />
        <button
          v-for="lesson in sorted"
          :key="lesson.id"
          type="button"
          class="lesson"
          @click="opened = lesson"
        >
          <span class="text">{{ lesson.text }}</span>
          <span class="chevron" aria-hidden="true">&#8250;</span>
        </button>
      </div>
      <p v-if="sorted.length === 0" class="note">
        Things you've learned and want to remember. One shows up on each day.
      </p>

      <PhoneLessonDialog v-if="adding" @close="adding = false" />
      <PhoneLessonDialog
        v-if="opened"
        :key="opened.id"
        :lesson="opened"
        @close="opened = null"
      />
    </template>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-lesson-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.card {
  @include p.card;

  > :not(:last-child) {
    border-bottom: 1px solid var(--color-border-soft);
  }
}
.lesson {
  @include p.bare;
  @include p.row;
  padding-block: 0.5rem;
}
.text {
  flex: 1;
  min-width: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.chevron {
  @include p.chevron;
}
.note {
  @include p.note;
  margin: 0;
}
</style>
