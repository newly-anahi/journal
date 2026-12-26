<script setup lang="ts">
import { AddRow, ListRow, Section } from "@journal/ui-common";
import { computed, onMounted, ref } from "vue";

import type { Lesson } from "../api";
import { useLessons } from "../composables/useLessons";
import { useLoad } from "../composables/useLoad";
import { sortNewestFirst } from "../sort";
import PhoneLessonDialog from "./PhoneLessonDialog.vue";
import PhoneList from "./PhoneList.vue";

const emit = defineEmits<{ ready: [] }>();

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
  <PhoneList
    class="phone-lesson-list"
    :loaded="loaded"
    :error="loadError"
    name="Lessons"
    :retry="() => load(loadLessons)"
    :is-empty="sorted.length === 0"
    empty="Things you've learned and want to remember. One shows up on each day."
    @ready="emit('ready')"
  >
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

    <PhoneLessonDialog v-if="adding" @close="adding = false" />
    <PhoneLessonDialog
      v-if="opened"
      :key="opened.id"
      :lesson="opened"
      @close="opened = null"
    />
  </PhoneList>
</template>

<style scoped lang="scss">
.text {
  display: block;
  white-space: pre-wrap;
}
</style>
