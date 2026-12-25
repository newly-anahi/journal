<script setup lang="ts">
import { Button, Modal } from "@journal/ui-common";

import type { Task } from "../api";
import TaskDetailsFields from "./TaskDetailsFields.vue";

// Mounted only while open, and keyed by the task.
defineProps<{ task: Task }>();

const emit = defineEmits<{ close: [] }>();
</script>

<template>
  <Modal :model-value="true" @update:model-value="emit('close')">
    <div class="details-form">
      <h2 class="task-name">{{ task.text }}</h2>
      <TaskDetailsFields :task="task" />
      <Button class="done" variant="accent" @click="emit('close')">Done</Button>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// The modal is teleported out of the phone layout, so sizes are set here.
.details-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  color: var(--color-text);
}
.task-name {
  margin: 0;
  font-size: 1rem;
  overflow-wrap: anywhere;
}
.done {
  align-self: flex-end;
  min-height: r.$touch-target;
}
</style>
