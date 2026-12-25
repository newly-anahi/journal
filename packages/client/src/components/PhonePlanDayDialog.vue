<script setup lang="ts">
import { Button, Modal } from "@journal/ui-common";
import { computed, ref } from "vue";

import { taskChanges, useTasks } from "../composables/useTasks";
import { formatDayOfMonth } from "../dates";
import { newestFirst } from "../todoGroups";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhoneTodoDialog from "./PhoneTodoDialog.vue";

// Adds a todo to one day: a new one, or one with no date. Mounted only while open.
const props = defineProps<{ date: string }>();

const emit = defineEmits<{ close: [] }>();

const { tasks, changeTask } = useTasks();

// Whether the dialog for a new todo is open over this one.
const adding = ref(false);

const undated = computed(() => {
  const open = tasks.value.filter(
    (t) => t.done_date === null && t.planned_date === null,
  );
  return open.sort(newestFirst);
});

const isFailed = (id: string) => taskChanges.errorOf(id) !== null;
const isSaving = (id: string) =>
  taskChanges.get(id) !== undefined && !isFailed(id);

function give(id: string) {
  return changeTask(id, { planned_date: props.date });
}
</script>

<template>
  <Modal :model-value="true" @update:model-value="emit('close')">
    <div class="phone-plan-day-dialog">
      <p class="heading">Add a todo for {{ formatDayOfMonth(date) }}</p>
      <Button @click="adding = true">New todo</Button>
      <template v-if="undated.length > 0">
        <p class="label">No date</p>
        <div class="undated">
          <div v-for="task in undated" :key="task.id">
            <button
              type="button"
              class="todo"
              :disabled="isSaving(task.id)"
              @click="give(task.id)"
            >
              {{ task.text }}
            </button>
            <small v-if="isSaving(task.id)" role="status">Saving...</small>
            <PhoneNotSaved
              v-if="isFailed(task.id)"
              @retry="taskChanges.flush(task.id)"
            />
          </div>
        </div>
      </template>
      <Button @click="emit('close')">Done</Button>
    </div>
  </Modal>
  <PhoneTodoDialog v-if="adding" :day="date" @close="adding = false" />
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

// The modal is teleported out of the phone layout, so sizes are set here.
.phone-plan-day-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  color: var(--color-text);

  .button {
    min-height: r.$touch-target;
  }
}
.heading {
  margin: 0;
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
