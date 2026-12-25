<script setup lang="ts">
import { Button, Modal, TextInput } from "@journal/ui-common";
import { computed, shallowReactive } from "vue";

import { useNewTodo } from "../composables/useNewTodo";
import { taskTextDrafts, useTasks } from "../composables/useTasks";
import { formatDayOfMonth } from "../dates";
import { newestFirst } from "../todoGroups";
import PhoneNotSaved from "./PhoneNotSaved.vue";

// Adds a todo to one day: a new one, or one with no date. Mounted only while open.
const props = defineProps<{ date: string }>();

const emit = defineEmits<{ close: [] }>();

const { tasks, updateTask } = useTasks();
const { boxOf, add } = useNewTodo();
const box = boxOf(props.date);

const undated = computed(() => {
  const open = tasks.value.filter(
    (t) => t.done_date === null && t.planned_date === null,
  );
  return open.sort(newestFirst);
});

// The todos on their way to the day, and those that failed.
const saving = shallowReactive(new Set<string>());
const failed = shallowReactive(new Set<string>());

async function give(id: string) {
  saving.add(id);
  failed.delete(id);

  try {
    await updateTask(id, { planned_date: props.date });
  } catch {
    failed.add(id);
  }
  saving.delete(id);
}
</script>

<template>
  <Modal :model-value="true" @update:model-value="emit('close')">
    <div class="phone-add-todo-dialog">
      <p class="heading">Add a todo for {{ formatDayOfMonth(date) }}</p>
      <div class="new">
        <TextInput
          v-model="box.text"
          aria-label="New todo"
          @keyup.enter="add(date)"
        />
        <Button variant="accent" :disabled="box.saving" @click="add(date)">
          Add
        </Button>
      </div>
      <PhoneNotSaved v-if="box.failed" @retry="add(date)" />
      <template v-if="undated.length > 0">
        <p class="label">No date</p>
        <div class="undated">
          <div v-for="task in undated" :key="task.id">
            <button
              type="button"
              class="todo"
              :disabled="saving.has(task.id)"
              @click="give(task.id)"
            >
              {{ taskTextDrafts.get(task.id) ?? task.text }}
            </button>
            <PhoneNotSaved v-if="failed.has(task.id)" @retry="give(task.id)" />
          </div>
        </div>
      </template>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

// The modal is teleported out of the phone layout, so sizes are set here.
.phone-add-todo-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  color: var(--color-text);

  .button {
    min-height: r.$touch-target;
  }

  .text-input {
    flex: 1;
    min-width: 0;
    min-height: r.$touch-target;
    font-size: 16px;
  }
}
.heading {
  margin: 0;
}
.new {
  display: flex;
  gap: 0.5rem;
}
.label {
  @include p.note;
  margin: 0;
}
.undated {
  max-height: 50dvh;
  overflow-y: auto;

  > :not(:last-child) {
    border-bottom: 1px solid var(--color-border-soft);
  }
}
.todo {
  @include p.bare;
  width: 100%;
  min-height: 48px;
  overflow-wrap: anywhere;

  &:disabled {
    color: var(--color-text-muted);
  }
}
</style>
