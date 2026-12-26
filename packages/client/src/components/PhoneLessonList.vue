<script setup lang="ts">
import { AddRow, ListRow, Section } from "@journal/ui-common";
import { computed, onMounted, ref } from "vue";

import type { Lesson } from "../api";
import { useLessons } from "../composables/useLessons";
import { useLoad } from "../composables/useLoad";
import { sortNewestFirst } from "../sort";
import PhoneEmptyNote from "./PhoneEmptyNote.vue";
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
      :message="`Lessons didn't load: ${loadError}`"
      :retry="() => load(loadLessons)"
    />
    <p v-else-if="!loaded" class="note">Loading...</p>
    <template v-else>
      <Section>
        <AddRow label="Add a lesson" @add="adding = true" />
        <ListRow
          v-for="lesson in sorted"
          :key="lesson.id"
          opens
          @open="opened = lesson"
        >
          <span class="text">{{ lesson.text }}</span>
        </ListRow>
      </Section>
      <PhoneEmptyNote v-if="sorted.length === 0">
        Things you've learned and want to remember. One shows up on each day.
      </PhoneEmptyNote>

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
.text {
  display: block;
  white-space: pre-wrap;
}
.note {
  @include p.note;
  margin: 0;
  padding: 0.75rem 0.25rem 0;
}
</style>
