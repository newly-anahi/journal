<script setup lang="ts">
import { computed, ref } from "vue";

import type { Task } from "../api";
import { taskChanges, useTasks } from "../composables/useTasks";
import { formatDayOfMonth } from "../dates";
import { daysAhead, waitingTasks } from "../weekReview";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhonePlanDayDialog from "./PhonePlanDayDialog.vue";
import PhoneTodoDialog from "./PhoneTodoDialog.vue";

// The seven days from tomorrow, each with its open todos.
const props = defineProps<{ today: string }>();

const { tasks, retryRemove, isDeleteFailed } = useTasks();

const days = computed(() => daysAhead(tasks.value, props.today));

// The day being added to, and the todo whose dialog is open.
const addingTo = ref<string | null>(null);
// The todo as opened: one deleted meanwhile keeps its dialog.
const opened = ref<Task | null>(null);
// The day of a new todo, when none waits for a day.
const newOn = ref<string | null>(null);

function add(date: string) {
  const waits = waitingTasks(tasks.value, props.today).length > 0;

  if (waits) addingTo.value = date;
  else newOn.value = date;
}
</script>

<template>
  <div class="phone-week-ahead">
    <div v-for="day in days" :key="day.date" class="day">
      <div class="line">
        <small class="date">{{ formatDayOfMonth(day.date) }}</small>
        <div class="todos">
          <template v-for="task in day.tasks" :key="task.id">
            <button type="button" class="todo" @click="opened = task">
              {{ task.text }}
            </button>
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
          @click="add(day.date)"
        >
          +
        </button>
      </div>
    </div>

    <PhonePlanDayDialog
      v-if="addingTo !== null"
      :key="addingTo"
      :date="addingTo"
      @close="addingTo = null"
    />
    <PhoneTodoDialog
      v-if="newOn !== null"
      :key="newOn"
      :day="newOn"
      @close="newOn = null"
    />
    <PhoneTodoDialog
      v-if="opened"
      :key="opened.id"
      :task="opened"
      @close="opened = null"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.day:not(:last-of-type) {
  border-bottom: 1px solid var(--color-border-soft);
}
.line {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  min-height: 44px;
}
.date {
  @include p.note;
  display: flex;
  align-items: center;
  flex-shrink: 0;
  width: 3.5rem;
  min-height: 44px;
}
.todos {
  flex: 1;
  min-width: 0;
}
.todo {
  @include p.bare;
  display: block;
  width: 100%;
  min-height: 44px;
  color: var(--color-accent-strong);
  overflow-wrap: anywhere;

  ~ .todo {
    min-height: 32px;
  }
}
.add {
  @include p.link;
  justify-content: center;
  font-size: 1.25rem;
}
</style>
