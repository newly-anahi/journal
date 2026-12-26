<script setup lang="ts">
import { Section } from "@journal/ui-common";
import { computed, ref } from "vue";

import type { Task } from "../api";
import { useLoad } from "../composables/useLoad";
import { useTasks } from "../composables/useTasks";
import { useToday } from "../composables/useToday";
import { listNote } from "../dayTodos";
import { todoGroups } from "../todoGroups";
import PhoneEmptyNote from "./PhoneEmptyNote.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";
import PhoneNewTodoRow from "./PhoneNewTodoRow.vue";
import PhoneTodoDialog from "./PhoneTodoDialog.vue";
import PhoneTodoRow from "./PhoneTodoRow.vue";

// Every open todo by day, and those done today. A tick counts for today.
const today = useToday();
const { tasks, loaded, loadTasks } = useTasks();
const { error, load } = useLoad();
if (!loaded.value) load(loadTasks);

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

// The todo as opened: one deleted meanwhile keeps its dialog.
const opened = ref<Task | null>(null);
</script>

<template>
  <div class="phone-todo-groups">
    <PhoneLoadFailure
      v-if="!loaded && error !== null"
      :message="`Todos didn't load: ${error}`"
      :retry="() => load(loadTasks)"
    />
    <p v-else-if="!loaded" class="note">Loading...</p>
    <template v-else>
      <Section>
        <PhoneNewTodoRow :is-listed="isListed" />
      </Section>
      <PhoneEmptyNote v-if="groups.length === 0">
        Nothing to do
      </PhoneEmptyNote>
      <p v-else-if="!hasOpen" class="note">Nothing to do</p>
      <Section v-for="group in groups" :key="group.title" :title="group.title">
        <PhoneTodoRow
          v-for="task in group.tasks"
          :key="task.id"
          :task="task"
          :date="today"
          :note="listNote(task, today)"
          @open="opened = task"
        />
      </Section>
    </template>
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

.note {
  @include p.note;
  margin: 0;
  padding: 0.75rem 0.25rem 0;
}
</style>
