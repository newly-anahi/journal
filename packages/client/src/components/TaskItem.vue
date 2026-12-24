<script setup lang="ts">
import {
  Alert,
  Confirm,
  Icon,
  IconButton,
  TextInput,
} from "@journal/ui-common";
import { CalendarClock, Trash2 } from "lucide-vue-next";
import { ref, watch } from "vue";

import type { Task } from "../api";
import { useDraft } from "../composables/useDraft";
import { taskTextDrafts } from "../composables/useTasks";

// One row, not-done (editable text) or done (crossed out). Saves its own text,
// on blur; emits every other change. A blank text reverts on blur.
// `note` is a short muted line about the task's day. Only an open task has a day to pick.
const props = defineProps<{ task: Task; done: boolean; note?: string }>();

const emit = defineEmits<{
  toggle: [];
  remove: [];
  pickDay: [];
}>();

const { error, schedule, flush } = useDraft(taskTextDrafts, props.task.id);

// The text as last committed here, saved or not.
function committedText() {
  return taskTextDrafts.get(props.task.id) ?? props.task.text;
}

const draft = ref(committedText());

// A save can land after this row is mounted. An edited draft is left alone.
watch(
  () => props.task.text,
  (text, previous) => {
    if (draft.value === previous) draft.value = text;
  },
);

function commitText() {
  const committed = committedText();
  const text = draft.value.trim();
  draft.value = text === "" ? committed : text;

  if (draft.value !== committed) schedule(draft.value);
  flush();
}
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
    <div class="task-main">
      <span v-if="done" class="done-text">{{ task.text }}</span>
      <TextInput v-else v-model="draft" @blur="commitText" />
      <span v-if="note !== undefined" class="task-note">{{ note }}</span>
      <Alert v-if="error !== null" class="task-error">{{ error }}</Alert>
    </div>
    <IconButton
      v-if="!done"
      :aria-label="`Pick a day for ${task.text}`"
      :title="`Pick a day for ${task.text}`"
      @click="emit('pickDay')"
    >
      <Icon :icon="CalendarClock" :size="14" />
    </IconButton>
    <Confirm title="Delete this task?" confirm-label="Delete" variant="danger">
      <IconButton
        variant="danger"
        aria-label="Delete task"
        @click="emit('remove')"
      >
        <Icon :icon="Trash2" :size="14" />
      </IconButton>
    </Confirm>
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

.task-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0;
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
.task-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}
// Lines up with the text inside the input above it.
.task-note {
  padding-left: 0.5rem;
  font-size: 0.8125rem;
  color: var(--color-text-muted);
}
.task-error {
  margin-top: 0.25rem;
}
.done-text {
  color: var(--color-text-muted);
  text-decoration: line-through;
  font-size: 0.9rem;
}
</style>
