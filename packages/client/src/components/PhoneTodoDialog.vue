<script setup lang="ts">
import { Alert, Button, Confirm, Modal, TextInput } from "@journal/ui-common";
import { DateTime } from "luxon";
import { onBeforeUnmount, ref, watch } from "vue";

import type { Task } from "../api";
import { useAction } from "../composables/useAction";
import { taskChanges, taskTextDrafts, useTasks } from "../composables/useTasks";
import TaskDetailsFields from "./TaskDetailsFields.vue";

// One todo's text, description, location, day and delete. Mounted only while
// open. The text saves when the dialog closes, a day is tapped or the app is
// hidden. TaskDetailsFields saves the description and location.
const props = defineProps<{ task: Task }>();

const emit = defineEmits<{ close: [] }>();

const { tasks, changeTask, removeTask } = useTasks();
const { error, attemptOnce } = useAction();

// The text as last committed, saved or not.
function committedText() {
  return taskTextDrafts.get(props.task.id) ?? props.task.text;
}

const draft = ref(committedText());

// A reload can change the text. An edited box is left alone.
watch(
  () => props.task.text,
  (text, previous) => {
    if (draft.value === previous) draft.value = text;
  },
);

function commitText() {
  const id = props.task.id;
  // Deleted: its text has nowhere to go.
  if (!tasks.value.some((t) => t.id === id)) return;

  const text = draft.value.trim();
  const committed = committedText();
  if (text !== "" && text !== committed) taskTextDrafts.schedule(id, text);
  taskTextDrafts.flush(id);
}

// Android can end a hidden app without closing the dialog.
function commitWhenHidden() {
  if (document.visibilityState === "hidden") commitText();
}

document.addEventListener("visibilitychange", commitWhenHidden);
onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", commitWhenHidden);
  commitText();
});

async function pickDay(plannedDate: string | null) {
  const id = props.task.id;
  commitText();

  if (await changeTask(id, { planned_date: plannedDate })) emit("close");
}

function pickToday() {
  return pickDay(DateTime.now().toISODate());
}

function pickTomorrow() {
  return pickDay(DateTime.now().plus({ days: 1 }).toISODate());
}

// Bumped to show the stored day again: the box keeps what was picked.
const dateBox = ref(0);

// Cleared means no date.
async function pickTyped(value: string) {
  await pickDay(value === "" ? null : value);
  dateBox.value++;
}

async function remove() {
  const id = props.task.id;
  const removed = await attemptOnce(id, () => removeTask(id));
  if (removed) emit("close");
}
</script>

<template>
  <Modal :model-value="true" @update:model-value="emit('close')">
    <div class="phone-todo-dialog">
      <TextInput
        v-model="draft"
        aria-label="Todo"
        @keyup.enter="emit('close')"
      />
      <TaskDetailsFields :task="task" />
      <div class="choices">
        <Button @click="pickToday">Today</Button>
        <Button @click="pickTomorrow">Tomorrow</Button>
        <Button @click="pickDay(null)">No date</Button>
      </div>
      <label class="another">
        Another day
        <TextInput
          :key="dateBox"
          :model-value="task.planned_date ?? ''"
          type="date"
          :min="DateTime.now().toISODate()"
          @update:model-value="pickTyped"
        />
      </label>
      <Alert v-if="error !== null">{{ error }}</Alert>
      <Alert v-if="taskChanges.errorOf(task.id) !== null">
        {{ taskChanges.errorOf(task.id) }}
      </Alert>
      <Confirm
        title="Delete this todo?"
        confirm-label="Delete"
        variant="danger"
      >
        <Button variant="danger" @click="remove">Delete</Button>
      </Confirm>
      <Button variant="accent" @click="emit('close')">Done</Button>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// The modal is teleported out of the phone layout, so sizes are set here.
.phone-todo-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  color: var(--color-text);

  .button {
    justify-content: center;
    min-height: r.$touch-target;
  }

  .text-input {
    min-width: 0;
    min-height: r.$touch-target;
    font-size: 16px;
  }
}
.choices {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
}
.another {
  display: flex;
  align-items: center;
  gap: 0.5rem;

  .text-input {
    flex: 1;
  }
}
</style>
