<script setup lang="ts">
import { Alert, TextArea, TextInput } from "@journal/ui-common";
import { computed } from "vue";

import type { Task } from "../api";
import { useDraft } from "../composables/useDraft";
import {
  detailsOf,
  taskDetailsDrafts,
  type TaskDetails,
} from "../composables/useTasks";
import MapLink from "./MapLink.vue";

// A todo's description and location. They save once typing pauses, and when the
// dialog holding them closes.
const props = defineProps<{ task: Task }>();

const { error, schedule } = useDraft(taskDetailsDrafts, props.task.id);

// Keeps the other field's unsaved value in the draft.
function box(field: keyof TaskDetails) {
  return computed({
    get: () => detailsOf(props.task)[field],
    set: (value: string) =>
      schedule({ ...taskDetailsDrafts.get(props.task.id), [field]: value }),
  });
}

const description = box("description");
const location = box("location");
</script>

<template>
  <div class="task-details-fields">
    <label class="field">
      Description
      <TextArea v-model="description" rows="4" />
    </label>
    <label class="field">
      Location
      <TextInput v-model="location" placeholder="Address, place or maps link" />
    </label>
    <MapLink v-if="location.trim() !== ''" :location="location" />
    <Alert v-if="error !== null">{{ error }}</Alert>
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// The modal is teleported out of the phone layout, so sizes are set here.
.task-details-fields {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  font-size: 0.875rem;
  color: var(--color-text-muted);

  .text-input,
  .text-area {
    min-width: 0;
    min-height: r.$touch-target;
    font-size: 16px;
  }

  .text-area {
    padding: 0.5rem;
    font-family: var(--font-sans);
  }
}
.map-link {
  min-height: r.$touch-target;
}
</style>
