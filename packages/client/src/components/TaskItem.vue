<script setup lang="ts">
import { Clickable, Confirm, Icon, TextInput } from "@journal/ui-common";
import { CalendarDays, Trash2 } from "lucide-vue-next";
import { useRouter } from "vue-router";

import type { Entry, Task } from "../api";

// One row -- not-done (editable text, checkbox to mark done) or done
// (crossed-out, checkbox to un-mark, badge linking to the day it was done).
// Owns no data, just emits intent -- TasksPanel owns the actual mutations,
// same split as BucketListItem/BucketListPanel.
defineProps<{ task: Task; done: boolean; linkedEntry?: Entry }>();

const emit = defineEmits<{
  toggle: [];
  remove: [];
  updateText: [text: string];
  saveText: [];
}>();

const router = useRouter();
</script>

<template>
  <div class="task-item">
    <label class="task-check">
      <input
        type="checkbox"
        class="task-checkbox"
        :checked="done"
        @change="emit('toggle')"
      />
    </label>
    <span v-if="done" class="task-text done-text">{{ task.text }}</span>
    <TextInput
      v-else
      :model-value="task.text"
      class="task-text"
      @update:model-value="emit('updateText', $event)"
      @blur="emit('saveText')"
    />
    <Clickable
      v-if="done && linkedEntry"
      class="done-badge"
      @click="router.push(`/entries/${linkedEntry.id}`)"
    >
      <Icon :icon="CalendarDays" :size="12" />
      {{ task.done_date }}
    </Clickable>
    <Confirm title="Delete this task?" confirm-label="Delete" variant="danger">
      <Clickable class="task-delete" @click="emit('remove')">
        <Icon :icon="Trash2" :size="14" />
      </Clickable>
    </Confirm>
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

.task-item {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.3rem 0;
}
// The label is the touch target; the checkbox itself stays small.
.task-check {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;

  @include r.phone {
    width: r.$touch-target;
    height: r.$touch-target;
  }
}
.task-checkbox {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--color-accent);

  @include r.phone {
    width: 22px;
    height: 22px;
  }
}
.task-text {
  flex: 1;
  min-width: 0;
}
.done-text {
  color: var(--color-text-muted);
  text-decoration: line-through;
  font-size: 0.9rem;
}
.task-delete {
  flex-shrink: 0;
  color: var(--color-text-muted);

  &:hover {
    color: var(--color-danger);
  }
}
.done-badge {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.75rem;
  color: var(--color-text-muted);

  &:hover {
    color: var(--color-accent-strong);
  }
}
</style>
