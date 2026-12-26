<script setup lang="ts">
import { computed, ref } from "vue";

import type { Task } from "../api";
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
const todos = useKeptRows(
  !isToday.value,
  (kept) => dayTodos(tasks.value, props.date, props.today, kept),
  (row) => row.task.id,
);
const isListed = (id: string) => todos.value.some((row) => row.task.id === id);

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
        @open="opened = row.task"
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
