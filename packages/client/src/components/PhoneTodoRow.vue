<script setup lang="ts">
import { computed } from "vue";

import type { Task } from "../api";
import { taskChanges, taskTextDrafts, useTasks } from "../composables/useTasks";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhoneTick from "./PhoneTick.vue";

// One todo. A tick dates it `date`, and shows before the server answers.
const props = defineProps<{ task: Task; date: string; note?: string }>();

defineEmits<{ open: [] }>();

const { changeTask, retryRemove, isDeleteFailed } = useTasks();

// A change that failed shows as not made, until a retry works.
const failed = computed(() => taskChanges.errorOf(props.task.id) !== null);
// The tick on its way.
const pending = computed(() =>
  failed.value ? undefined : taskChanges.get(props.task.id)?.done_date,
);
const done = computed(() => {
  const doneDate =
    pending.value === undefined ? props.task.done_date : pending.value;
  return doneDate !== null;
});

const text = computed(
  () => taskTextDrafts.get(props.task.id) ?? props.task.text,
);

function tick(next: boolean) {
  return changeTask(props.task.id, { done_date: next ? props.date : null });
}
</script>

<template>
  <div class="phone-todo-row">
    <div class="line">
      <PhoneTick
        :checked="done"
        :label="text"
        :disabled="pending !== undefined"
        @change="tick"
      />
      <button
        type="button"
        class="text"
        :class="{ done }"
        @click="$emit('open')"
      >
        {{ text }}
      </button>
      <small v-if="note !== undefined" class="note">{{ note }}</small>
    </div>
    <PhoneNotSaved v-if="failed" @retry="taskChanges.flush(task.id)" />
    <PhoneNotSaved
      v-if="isDeleteFailed(task.id)"
      message="Not deleted."
      @retry="retryRemove(task.id)"
    />
    <PhoneNotSaved
      v-if="taskTextDrafts.errorOf(task.id) !== null"
      @retry="taskTextDrafts.flush(task.id)"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.line {
  @include p.row;
}
.text {
  @include p.bare;
  flex: 1;
  min-width: 0;
  min-height: 48px;
  overflow-wrap: anywhere;

  &.done {
    color: var(--color-text-muted);
    text-decoration: line-through;
  }
}
.note {
  @include p.note;
  flex-shrink: 0;
}
</style>
