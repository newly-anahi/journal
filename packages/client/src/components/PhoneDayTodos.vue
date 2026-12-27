<script setup lang="ts">
import { computed, ref, shallowReactive, watch } from "vue";

import type { Task } from "../api";
import { useHeld } from "../composables/useHeld";
import { useKeptRows } from "../composables/useKeptRows";
import { useSectionLoad } from "../composables/useSectionLoad";
import { useTasks } from "../composables/useTasks";
import { dayTodos } from "../dayTodos";
import PhoneDaySection from "./PhoneDaySection.vue";
import PhoneNewTodoRow from "./PhoneNewTodoRow.vue";
import PhoneTodoDialog from "./PhoneTodoDialog.vue";
import PhoneTodoRow from "./PhoneTodoRow.vue";

// A day's "To do". A past day keeps a row unticked on it.
const props = defineProps<{ date: string; today: string; ready: boolean }>();

const emit = defineEmits<{ settled: [] }>();

const { tasks, loaded, loadTasks } = useTasks();
const { failure, retry } = useSectionLoad(loaded, loadTasks, () =>
  emit("settled"),
);

const isToday = computed(() => props.date === props.today);
const { today: now, ids: held, isAnyShown, show, toggle } = useHeld();
// Held at any time on this screen: its place stays till the screen goes.
const keptPlaces = shallowReactive(new Set<string>());
watch(held, (ids) => ids.forEach((id) => keptPlaces.add(id)), {
  immediate: true,
});
const todos = useKeptRows(
  !isToday.value,
  (kept) => dayTodos(tasks.value, props.date, props.today, kept, keptPlaces),
  (row) => row.task.id,
);
const isListed = (id: string) => todos.value.some((row) => row.task.id === id);

// Past midnight this screen is no longer today's.
const onToday = computed(() => props.date === now.value);
show(() => {
  if (!onToday.value) return [];

  const open = todos.value.filter((row) => row.task.done_date === null);
  return open.map((row) => row.task.id);
});

// The todo as opened: one deleted meanwhile keeps its dialog.
const opened = ref<Task | null>(null);
</script>

<template>
  <div class="phone-day-todos">
    <PhoneDaySection
      title="To do"
      all="All todos"
      :is-today="isToday"
      :ready="ready"
      :is-empty="todos.length === 0"
      :failure="failure === null ? null : `Todos didn't load: ${failure}`"
      :retry="retry"
    >
      <PhoneTodoRow
        v-for="row in todos"
        :key="row.task.id"
        :task="row.task"
        :date="date"
        :note="row.note"
        :holdable="onToday"
        :held="onToday && held.has(row.task.id)"
        :quiet="onToday && isAnyShown"
        @open="opened = row.task"
        @hold="toggle(row.task.id)"
      />
      <PhoneNewTodoRow v-if="isToday" :is-listed="isListed" />
    </PhoneDaySection>

    <PhoneTodoDialog
      v-if="opened"
      :key="opened.id"
      :task="opened"
      @close="opened = null"
    />
  </div>
</template>
