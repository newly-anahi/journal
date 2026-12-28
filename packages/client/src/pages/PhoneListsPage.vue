<script setup lang="ts">
import { Choice } from "@journal/ui-common";
import {
  MessageCircleQuestionMark,
  Mountain,
  Repeat,
  SquareCheck,
  StickyNote,
} from "lucide-vue-next";
import { type Component, computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import NotificationList from "../components/NotificationList.vue";
import PhoneBucketList from "../components/PhoneBucketList.vue";
import PhoneHabitList from "../components/PhoneHabitList.vue";
import PhoneLessonList from "../components/PhoneLessonList.vue";
import PhoneNoteList from "../components/PhoneNoteList.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import PhoneSetList from "../components/PhoneSetList.vue";
import PhoneTodoGroups from "../components/PhoneTodoGroups.vue";
import { useLastList } from "../composables/useLastList";
import { useArrived } from "../composables/usePage";
import { LIST_PLACES, type ListLabel } from "../listPlaces";
import { reminderAvailable } from "../shell";

// The list shown lives in the URL (`?list=bucket`). None there is todos.
const LIST_ICONS: Record<ListLabel, Component> = {
  Todos: SquareCheck,
  Habits: Repeat,
  Bucket: Mountain,
  Questions: MessageCircleQuestionMark,
  Notes: StickyNote,
};
const LISTS = LIST_PLACES.map((list) => ({
  ...list,
  icon: LIST_ICONS[list.label],
}));
// Notes holds two lists, picked on top of it.
const NOTE_LISTS = [
  { value: "notes" as const, label: "Notes" },
  { value: "lessons" as const, label: "Lessons" },
];

const route = useRoute();
const router = useRouter();

const shown = computed(() => {
  const named = [...LISTS, ...NOTE_LISTS].find(
    (list) => list.value === route.query.list,
  );

  return named?.value ?? "todos";
});
// The one of the five that's lit.
const place = computed(() =>
  shown.value === "lessons" ? "notes" : shown.value,
);

// A tap, a swipe and a link all count as using it.
const lastList = useLastList();
const arrived = useArrived();
watch(
  [shown, arrived],
  ([list, isHere]) => {
    if (isHere) lastList.value = list;
  },
  { immediate: true },
);

// The list that's in: each loads itself, and says so.
const readyList = ref<string | null>(null);

// Replaces: Back leaves the tab, not the switch, and goes where it would.
function show(list: string) {
  const from = route.query.from;
  router.replace({ name: "phone-lists", query: { list, from } });
}
</script>

<template>
  <PhoneScreen
    class="phone-lists"
    :place="`list:${shown}`"
    :ready="readyList === shown"
  >
    <!-- Over what swipes and scrolls, so it stands still. -->
    <Teleport v-if="arrived" defer to="#phone-switch-slot">
      <div class="list-switch">
        <Choice
          :model-value="place"
          :options="LISTS"
          label="List"
          @update:model-value="show"
        />
      </div>
    </Teleport>
    <Choice
      v-if="place === 'notes'"
      :model-value="shown"
      :options="NOTE_LISTS"
      label="Notes or lessons"
      class="tabs"
      @update:model-value="show"
    />
    <template v-if="shown === 'habits'">
      <PhoneHabitList @ready="readyList = shown" />
      <NotificationList v-if="reminderAvailable" />
    </template>
    <PhoneSetList
      v-else-if="shown === 'questions'"
      @ready="readyList = shown"
    />
    <PhoneBucketList
      v-else-if="shown === 'bucket'"
      @ready="readyList = shown"
    />
    <PhoneNoteList v-else-if="shown === 'notes'" @ready="readyList = shown" />
    <PhoneLessonList
      v-else-if="shown === 'lessons'"
      @ready="readyList = shown"
    />
    <PhoneTodoGroups v-else @ready="readyList = shown" />
  </PhoneScreen>
</template>

<style scoped lang="scss">
.list-switch {
  flex-shrink: 0;
  padding: 0 0.75rem 0.75rem;
}
.tabs {
  margin-bottom: 0.75rem;
}
</style>
