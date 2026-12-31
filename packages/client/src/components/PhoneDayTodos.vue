<script setup lang="ts">
import { computed, ref, shallowReactive, useTemplateRef, watch } from "vue";

import type { Task } from "../api";
import { heldOn } from "../composables/useHeld";
import { useKeptRows } from "../composables/useKeptRows";
import { useSectionLoad } from "../composables/useSectionLoad";
import { useTasks } from "../composables/useTasks";
import { useToday } from "../composables/useToday";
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
// Held at any time on this screen: its place stays till the screen goes.
const keptPlaces = shallowReactive(new Set<string>());
watch(
  () => heldOn(props.date),
  (ids) => ids.forEach((id) => keptPlaces.add(id)),
  { immediate: true },
);
const todos = useKeptRows(
  !isToday.value,
  (kept) => {
    // Today keeps places for held ones, another day its unticked rows.
    const stay = isToday.value ? keptPlaces : kept;
    return dayTodos(tasks.value, props.date, props.today, stay);
  },
  (row) => row.task.id,
);
const isListed = (id: string) => todos.value.some((row) => row.task.id === id);

// Read as the day goes: past midnight nothing here can be held.
const currentDay = useToday();

const newTodo = useTemplateRef("newTodo");
defineExpose({ open: () => newTodo.value?.open() });

// The todo as opened: one deleted meanwhile keeps its dialog.
const opened = ref<Task | null>(null);
</script>

<template>
  <div class="phone-day-todos">
    <PhoneDaySection
      title="To do"
      all="All todos"
      list="todos"
      :is-today="isToday"
      :ready="ready"
      :is-empty="todos.length === 0"
      :failure="failure === null ? null : `Todos didn't load: ${failure}`"
      :retry="retry"
    >
      <PhoneTodoRow
        v-for="row in todos"
        :key="row.task.id"
        :data-todo="row.task.id"
        :task="row.task"
        :date="date"
        :note="row.note"
        :holdable="date === currentDay"
        @open="opened = row.task"
      />
      <PhoneNewTodoRow v-if="isToday" ref="newTodo" :is-listed="isListed" />
    </PhoneDaySection>

    <PhoneTodoDialog
      v-if="opened"
      :key="opened.id"
      :task="opened"
      @close="opened = null"
    />
  </div>
</template>
