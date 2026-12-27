<script setup lang="ts">
import { computed } from "vue";

import type { Task } from "../api";
import { endHold, heldOn, toggleHold } from "../composables/useHeld";
import { taskChanges, useTasks } from "../composables/useTasks";
import PhoneDetailsRow from "./PhoneDetailsRow.vue";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhoneTick from "./PhoneTick.vue";

// One todo. A tick dates it `date`, and shows before the server answers.
const props = defineProps<{
  task: Task;
  date: string;
  note?: string;
  /** A long press can hold it, unless done. */
  holdable?: boolean;
}>();

defineEmits<{ open: [] }>();

const { changeTask, latestTask } = useTasks();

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

const canHold = computed(() => props.holdable && !done.value);
const held = computed(
  () => canHold.value && heldOn(props.date).includes(props.task.id),
);

function tick(next: boolean) {
  if (next) endHold(props.task.id, props.date);
  return changeTask(props.task.id, { done_date: next ? props.date : null });
}

// With any tick still on its way.
const checklist = computed(() => latestTask(props.task).checklist);
</script>

<template>
  <div class="phone-todo-row">
    <PhoneDetailsRow
      :description="task.description"
      :location="task.location"
      :done="done"
      :holdable="canHold"
      :held="held"
      @open="$emit('open')"
      @hold="toggleHold(task.id, date)"
    >
      <template #start>
        <PhoneTick
          :checked="done"
          :label="task.text"
          :disabled="pending !== undefined"
          @change="tick"
        />
      </template>
      {{ task.text }}
      <template v-if="note !== undefined" #note>{{ note }}</template>
      <template v-if="checklist.length > 0" #below>
        <span class="items">
          <template v-for="(item, index) in checklist" :key="index">
            <template v-if="index > 0">, </template>
            <component :is="item.done ? 's' : 'span'">{{
              item.text
            }}</component>
          </template>
        </span>
      </template>
    </PhoneDetailsRow>
    <PhoneNotSaved v-if="failed" @retry="taskChanges.flush(task.id)" />
  </div>
</template>

<style scoped lang="scss">
.items {
  overflow-wrap: anywhere;
}
</style>
