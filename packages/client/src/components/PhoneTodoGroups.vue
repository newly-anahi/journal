<script setup lang="ts">
import { computed, ref } from "vue";

import { useAction } from "../composables/useAction";
import { useTasks } from "../composables/useTasks";
import { useToday } from "../composables/useToday";
import { noteFor } from "../dayTodos";
import { todoGroups } from "../todoGroups";
import PhoneAddTodo from "./PhoneAddTodo.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";
import PhoneSection from "./PhoneSection.vue";
import PhoneTodoDialog from "./PhoneTodoDialog.vue";
import PhoneTodoRow from "./PhoneTodoRow.vue";

// Every open todo by day, and those done today. A tick counts for today.
const today = useToday();
const { tasks, loaded, loadTasks } = useTasks();
const { error, attempt } = useAction();
if (!loaded.value) attempt(loadTasks);

const groups = computed(() => {
  const byDay = todoGroups(tasks.value, today.value);
  const all = [
    { title: "Earlier", tasks: byDay.earlier },
    { title: "Today", tasks: byDay.today },
    { title: "Coming up", tasks: byDay.comingUp },
    { title: "No date", tasks: byDay.noDate },
  ];

  return all.filter((group) => group.tasks.length > 0);
});
const hasOpen = computed(() => tasks.value.some((t) => t.done_date === null));

// Every open todo is listed.
const isListed = () => true;

// The todo whose dialog is open.
const openedId = ref<string | null>(null);
const opened = computed(() => tasks.value.find((t) => t.id === openedId.value));
</script>

<template>
  <div class="phone-todo-groups">
    <PhoneLoadFailure
      v-if="!loaded && error !== null"
      :message="`Todos didn't load: ${error}`"
      @retry="attempt(loadTasks)"
    />
    <p v-else-if="!loaded" class="note">Loading…</p>
    <template v-else>
      <div class="add">
        <PhoneAddTodo :is-listed="isListed" />
      </div>
      <p v-if="!hasOpen" class="note">Nothing to do</p>
      <PhoneSection
        v-for="group in groups"
        :key="group.title"
        :title="group.title"
      >
        <PhoneTodoRow
          v-for="task in group.tasks"
          :key="task.id"
          :task="task"
          :date="today"
          :note="noteFor(task, today)"
          @open="openedId = task.id"
        />
      </PhoneSection>
    </template>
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

.add {
  @include p.card;
}
.note {
  @include p.note;
  margin: 0;
  padding: 0.75rem 0.25rem 0;
}
</style>
