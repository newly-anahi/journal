<script setup lang="ts">
import { computed, ref } from "vue";

import type { Task } from "../api";
import { taskTextDrafts, useTasks } from "../composables/useTasks";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhoneTick from "./PhoneTick.vue";

// One todo. A tick dates it `date`, and shows before the server answers.
const props = defineProps<{ task: Task; date: string; note?: string }>();

defineEmits<{ open: [] }>();

const { updateTask } = useTasks();

// The tick on its way, and the one that failed.
const pending = ref<boolean | null>(null);
const failed = ref<boolean | null>(null);
const done = computed(() => pending.value ?? props.task.done_date !== null);

const text = computed(
  () => taskTextDrafts.get(props.task.id) ?? props.task.text,
);

async function tick(next: boolean) {
  pending.value = next;
  failed.value = null;

  try {
    await updateTask(props.task.id, { done_date: next ? props.date : null });
  } catch {
    failed.value = next;
  }
  pending.value = null;
}
</script>

<template>
  <div class="phone-todo-row">
    <div class="line">
      <PhoneTick
        :checked="done"
        :label="text"
        :disabled="pending !== null"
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
    <PhoneNotSaved v-if="failed !== null" @retry="tick(failed)" />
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
