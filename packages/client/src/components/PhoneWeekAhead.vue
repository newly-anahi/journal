<script setup lang="ts">
import { DateTime } from "luxon";
import { computed, ref } from "vue";

import type { Task } from "../api";
import { useTasks } from "../composables/useTasks";
import { listNote } from "../dayTodos";
import { comingUp } from "../weekReview";
import PhoneNewTodoRow from "./PhoneNewTodoRow.vue";
import PhoneTodoDialog from "./PhoneTodoDialog.vue";
import PhoneTodoRow from "./PhoneTodoRow.vue";

// The todos of the seven days after today, then "Add a todo" for tomorrow.
const props = defineProps<{ today: string }>();

const { tasks } = useTasks();

const rows = computed(() => comingUp(tasks.value, props.today));
const isListed = (id: string) => rows.value.some((task) => task.id === id);

const tomorrow = computed(() => {
  const day = DateTime.fromISO(props.today, { zone: "utc" });
  return day.plus({ days: 1 }).toISODate()!;
});

// The todo as opened: one deleted meanwhile keeps its dialog.
const opened = ref<Task | null>(null);
</script>

<template>
  <div class="phone-week-ahead">
    <PhoneTodoRow
      v-for="task in rows"
      :key="task.id"
      :task="task"
      :date="today"
      :note="listNote(task, today)"
      @open="opened = task"
    />
    <PhoneNewTodoRow :is-listed="isListed" :day="tomorrow" />
    <PhoneTodoDialog
      v-if="opened"
      :key="opened.id"
      :task="opened"
      @close="opened = null"
    />
  </div>
</template>

<style scoped lang="scss">
.phone-week-ahead > :not(:last-child) {
  border-bottom: 1px solid var(--color-border-soft);
}
</style>
