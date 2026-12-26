<script setup lang="ts">
import { Section } from "@journal/ui-common";
import { computed, ref } from "vue";

import type { Task } from "../api";
import { useSectionLoad } from "../composables/useSectionLoad";
import { useTasks } from "../composables/useTasks";
import { dayTodos } from "../dayTodos";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";
import PhoneNewTodoRow from "./PhoneNewTodoRow.vue";
import PhoneTodoDialog from "./PhoneTodoDialog.vue";
import PhoneTodoRow from "./PhoneTodoRow.vue";

// A day's "To do". A past day with none has no such part, once that's known.
const props = defineProps<{ date: string; today: string; ready: boolean }>();

const emit = defineEmits<{ settled: [] }>();

const { tasks, loaded, loadTasks } = useTasks();
const { failure, retry } = useSectionLoad(loaded, loadTasks, () =>
  emit("settled"),
);

const isToday = computed(() => props.date === props.today);
const todos = computed(() => dayTodos(tasks.value, props.date, props.today));
const isListed = (id: string) => todos.value.some((row) => row.task.id === id);
const shown = computed(
  () =>
    isToday.value ||
    !props.ready ||
    todos.value.length > 0 ||
    failure.value !== null,
);

// The todo as opened: one deleted meanwhile keeps its dialog.
const opened = ref<Task | null>(null);
</script>

<template>
  <div class="phone-day-todos">
    <Section v-if="shown" title="To do">
      <template v-if="isToday" #link>
        <RouterLink
          :to="{ name: 'phone-lists', query: { from: 'day' } }"
          class="link"
        >
          All todos
        </RouterLink>
      </template>
      <template v-if="ready">
        <PhoneLoadFailure
          v-if="failure !== null"
          :message="`Todos didn't load: ${failure}`"
          :retry="retry"
        />
        <template v-else>
          <PhoneTodoRow
            v-for="row in todos"
            :key="row.task.id"
            :task="row.task"
            :date="date"
            :note="row.note"
            @open="opened = row.task"
          />
          <PhoneNewTodoRow v-if="isToday" :is-listed="isListed" />
        </template>
      </template>
    </Section>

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

.link {
  @include p.link;
}
</style>
