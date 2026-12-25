<script setup lang="ts">
import { computed, ref } from "vue";

import { useNewTodo } from "../composables/useNewTodo";
import { taskChanges, taskTextDrafts, useTasks } from "../composables/useTasks";
import { formatDayOfMonth } from "../dates";
import { daysAhead } from "../weekReview";
import PhoneAddTodoDialog from "./PhoneAddTodoDialog.vue";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhoneTodoDialog from "./PhoneTodoDialog.vue";

// The seven days from tomorrow, each with its open todos.
const props = defineProps<{ today: string }>();

const { tasks, retryRemove, isDeleteFailed } = useTasks();
const { add, hasFailed } = useNewTodo();

// One given a day from "+ Add" that failed is still undated, so no day lists
// it: shown under the day it was meant for.
const failedFor = (date: string) =>
  tasks.value.filter(
    (t) =>
      t.planned_date === null &&
      taskChanges.errorOf(t.id) !== null &&
      taskChanges.get(t.id)?.planned_date === date,
  );
const days = computed(() =>
  daysAhead(tasks.value, props.today).map((day) => ({
    ...day,
    tasks: [...day.tasks, ...failedFor(day.date)],
  })),
);

// The day being added to, and the todo whose dialog is open.
const addingTo = ref<string | null>(null);
const openedId = ref<string | null>(null);
const opened = computed(() => tasks.value.find((t) => t.id === openedId.value));
</script>

<template>
  <div class="phone-week-ahead">
    <div v-for="day in days" :key="day.date" class="day">
      <div class="line">
        <small class="date">{{ formatDayOfMonth(day.date) }}</small>
        <div class="todos">
          <template v-for="task in day.tasks" :key="task.id">
            <button type="button" class="todo" @click="openedId = task.id">
              {{ taskTextDrafts.get(task.id) ?? task.text }}
            </button>
            <PhoneNotSaved
              v-if="taskTextDrafts.errorOf(task.id) !== null"
              @retry="taskTextDrafts.flush(task.id)"
            />
            <PhoneNotSaved
              v-if="taskChanges.errorOf(task.id) !== null"
              @retry="taskChanges.flush(task.id)"
            />
            <PhoneNotSaved
              v-if="isDeleteFailed(task.id)"
              message="Not deleted."
              @retry="retryRemove(task.id)"
            />
          </template>
        </div>
        <button
          type="button"
          class="add"
          :aria-label="`Add a todo for ${formatDayOfMonth(day.date)}`"
          @click="addingTo = day.date"
        >
          + Add
        </button>
      </div>
      <PhoneNotSaved v-if="hasFailed(day.date)" @retry="add(day.date)" />
    </div>

    <PhoneAddTodoDialog
      v-if="addingTo !== null"
      :key="addingTo"
      :date="addingTo"
      @close="addingTo = null"
    />
    <PhoneTodoDialog
      v-if="opened"
      :key="opened.id"
      :task="opened"
      @close="openedId = null"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.day:not(:last-of-type) {
  border-bottom: 1px solid var(--color-border-soft);
}
.line {
  @include p.row;
}
.date {
  @include p.note;
  flex-shrink: 0;
  width: 3.5rem;
}
.todos {
  flex: 1;
  min-width: 0;
}
.todo {
  @include p.bare;
  display: block;
  width: 100%;
  min-height: 48px;
  overflow-wrap: anywhere;
}
.add {
  @include p.link;
}
</style>
