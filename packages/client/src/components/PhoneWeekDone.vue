<script setup lang="ts">
import { computed, ref } from "vue";

import type { Task } from "../api";
import { taskTextDrafts, useTasks } from "../composables/useTasks";
import { weekDoneTasks } from "../weekReview";

// The todos done in one week: one line, or one per row.
// Keyed by week by the parent: a new week starts as one line.
const props = defineProps<{ week: string; isThisWeek: boolean }>();

const { tasks } = useTasks();

const done = computed(() => weekDoneTasks(tasks.value, props.week));
const textOf = (task: Task) => taskTextDrafts.get(task.id) ?? task.text;
const line = computed(() => done.value.map(textOf).join(", "));

const listed = ref(false);
</script>

<template>
  <div class="phone-week-done">
    <p v-if="done.length === 0" class="empty">
      {{ isThisWeek ? "Nothing yet" : "Nothing" }}
    </p>
    <p v-else-if="done.length === 1" class="todo">{{ line }}</p>
    <template v-else>
      <div class="summary">
        <span v-if="!listed" class="line">{{ line }}</span>
        <button
          type="button"
          class="show"
          :aria-expanded="listed"
          @click="listed = !listed"
        >
          {{ listed ? "Hide" : "Show" }}
        </button>
      </div>
      <template v-if="listed">
        <p v-for="task in done" :key="task.id" class="todo">
          {{ textOf(task) }}
        </p>
      </template>
    </template>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-week-done > :not(:last-child) {
  border-bottom: 1px solid var(--color-border-soft);
}
.summary {
  @include p.row;
  justify-content: flex-end;
}
.line {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.show {
  @include p.link;
  justify-content: flex-end;
}
.todo {
  margin: 0;
  padding-block: 0.75rem;
  overflow-wrap: anywhere;
}
.empty {
  @include p.note;
  margin: 0;
  padding-block: 0.75rem;
}
</style>
