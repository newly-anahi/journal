<script setup lang="ts">
import { Icon, IconButton, Section } from "@journal/ui-common";
import { Calendar } from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";

import type { Task } from "../api";
import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import PhoneLoading from "../components/PhoneLoading.vue";
import PhoneNewTodoRow from "../components/PhoneNewTodoRow.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import PhoneTodoDialog from "../components/PhoneTodoDialog.vue";
import PhoneTodoRow from "../components/PhoneTodoRow.vue";
import { useArrived } from "../composables/usePage";
import { useSectionLoad } from "../composables/useSectionLoad";
import { useTasks } from "../composables/useTasks";
import { useToday } from "../composables/useToday";
import { calendarRange } from "../dayColumn";
import { dayTodos } from "../dayTodos";
import { loadAhead } from "../loadAhead";

// A day to come: what's planned for it, and nothing else. A tick is today's.
const props = defineProps<{ date: string }>();

const router = useRouter();
const today = useToday();

const { tasks, loaded, loadTasks } = useTasks();
// Once in or failed.
const ready = ref(false);
const { failure, retry } = useSectionLoad(loaded, loadTasks, () => {
  ready.value = true;
});
const arrived = useArrived();
// The days before it may be a swipe away.
watch(
  () => ready.value && arrived.value,
  (isShown) => {
    if (isShown) loadAhead({ date: props.date, today: today.value });
  },
  { immediate: true },
);

const todos = computed(() => {
  const rows = dayTodos(tasks.value, props.date, today.value);
  return rows.map((row) => row.task);
});
const isListed = (id: string) => todos.value.some((task) => task.id === id);

// The calendar has no column past its year.
const hasColumn = computed(() => props.date <= calendarRange(today.value).last);

function showInCalendar() {
  const query = { day: props.date, from: "day" };
  return router.push({ name: "phone-calendar", query });
}

// The todo as opened: one deleted meanwhile keeps its dialog.
const opened = ref<Task | null>(null);
</script>

<template>
  <div class="phone-day-ahead">
    <Teleport v-if="hasColumn && arrived" defer to="#phone-bar-slot">
      <IconButton aria-label="Show in the calendar" @click="showInCalendar">
        <Icon :icon="Calendar" :size="22" />
      </IconButton>
    </Teleport>
    <PhoneScreen :place="`day:${date}`" :ready="ready">
      <PhoneLoading v-if="!ready" />
      <Section v-else title="To do">
        <PhoneLoadFailure
          v-if="failure !== null"
          :message="`Todos didn't load: ${failure}`"
          :retry="retry"
        />
        <template v-else>
          <PhoneTodoRow
            v-for="task in todos"
            :key="task.id"
            :task="task"
            :date="today"
            @open="opened = task"
          />
          <PhoneNewTodoRow :is-listed="isListed" :day="date" />
        </template>
      </Section>
    </PhoneScreen>
    <PhoneTodoDialog
      v-if="opened"
      :key="opened.id"
      :task="opened"
      @close="opened = null"
    />
  </div>
</template>

<style scoped lang="scss">
.phone-day-ahead {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
</style>
