<script setup lang="ts">
import { Section } from "@journal/ui-common";
import { computed, ref } from "vue";

import type { Task } from "../api";
import { useLoad } from "../composables/useLoad";
import { useTasks } from "../composables/useTasks";
import { useToday } from "../composables/useToday";
import { listNote } from "../dayTodos";
import { todoGroups } from "../todoGroups";
import PhoneList from "./PhoneList.vue";
import PhoneNewTodoRow from "./PhoneNewTodoRow.vue";
import PhoneTodoDialog from "./PhoneTodoDialog.vue";
import PhoneTodoRow from "./PhoneTodoRow.vue";

// Every open todo by day, and those done today. A tick counts for today.
const emit = defineEmits<{ ready: [] }>();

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
  <PhoneList
    class="phone-todo-groups"
    :loaded="loaded"
    :error="error"
    name="Todos"
    :retry="() => load(loadTasks)"
    :is-empty="groups.length === 0"
    empty="Nothing to do"
    @ready="emit('ready')"
  >
    <Section>
      <PhoneNewTodoRow :is-listed="isListed" />
    </Section>
    <p v-if="groups.length > 0 && !hasOpen" class="note">Nothing to do</p>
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
    <PhoneTodoDialog
      v-if="opened"
      :key="opened.id"
      :task="opened"
      @close="opened = null"
    />
  </PhoneList>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.note {
  @include p.screen-note;
}
</style>
