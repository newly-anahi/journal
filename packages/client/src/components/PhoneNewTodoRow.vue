<script setup lang="ts">
import { AddRow } from "@journal/ui-common";
import { ref } from "vue";

import type { Task } from "../api";
import { formatDayOfMonth } from "../dates";
import PhoneTodoDialog from "./PhoneTodoDialog.vue";

// "Add a todo". `isListed` says whether the screen shows one.
// `day` is the one a new todo starts on, else today.
const props = defineProps<{
  isListed: (id: string) => boolean;
  day?: string;
}>();

const adding = ref(false);
// Where the last one went, when it isn't listed here.
const elsewhere = ref<string | null>(null);

function open() {
  elsewhere.value = null;
  adding.value = true;
}

function onAdded(task: Task) {
  if (props.isListed(task.id)) return;

  elsewhere.value =
    task.planned_date === null
      ? "Added with no date, in All todos"
      : `Added for ${formatDayOfMonth(task.planned_date)}`;
}
</script>

<template>
  <div class="phone-new-todo-row">
    <AddRow label="Add a todo" @add="open" />
    <p v-if="elsewhere !== null" class="elsewhere" role="status">
      {{ elsewhere }}
    </p>
    <PhoneTodoDialog
      v-if="adding"
      :day="day"
      @close="adding = false"
      @added="onAdded"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.elsewhere {
  @include p.note;
  margin: 0;
  padding-bottom: 0.75rem;
}
</style>
