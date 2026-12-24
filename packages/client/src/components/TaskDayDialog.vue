<script setup lang="ts">
import { Alert, Button, Modal, TextInput } from "@journal/ui-common";
import { DateTime } from "luxon";
import { ref } from "vue";

import type { Task } from "../api";
import { useAction } from "../composables/useAction";
import { useTasks } from "../composables/useTasks";

// Mounted only while open, so the date input starts from the task each time.
const props = defineProps<{ task: Task }>();

const emit = defineEmits<{ close: [] }>();

const { updateTask } = useTasks();
const { error, attemptOnce } = useAction();

// Typing a date changes this digit by digit, so only "Set" saves it.
const typedDate = ref(props.task.planned_date ?? "");

async function save(plannedDate: string | null) {
  const id = props.task.id;

  const saved = await attemptOnce(id, () =>
    updateTask(id, { planned_date: plannedDate }),
  );
  if (saved) emit("close");
}

// The viewer's real calendar days, whichever day the list is showing.
function pickToday() {
  return save(DateTime.now().toISODate());
}

function pickTomorrow() {
  const tomorrow = DateTime.now().plus({ days: 1 });
  return save(tomorrow.toISODate());
}

function saveTyped() {
  if (typedDate.value === "") return;
  return save(typedDate.value);
}
</script>

<template>
  <Modal :model-value="true" @update:model-value="emit('close')">
    <div class="day-form">
      <span class="task-name">{{ task.text }}</span>
      <div class="choices">
        <Button @click="pickToday">Today</Button>
        <Button @click="pickTomorrow">Tomorrow</Button>
        <Button @click="save(null)">No day</Button>
      </div>
      <div class="date-row">
        <TextInput
          v-model="typedDate"
          type="date"
          aria-label="Day"
          @keyup.enter="saveTyped"
        />
        <Button
          variant="accent"
          :disabled="typedDate === ''"
          @click="saveTyped"
        >
          Set
        </Button>
      </div>
      <Alert v-if="error !== null">{{ error }}</Alert>
      <Button class="cancel" @click="emit('close')">Cancel</Button>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// The modal is teleported out of the phone layout, so sizes are set here.
.day-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  color: var(--color-text);

  .button {
    justify-content: center;
    min-height: r.$touch-target;
  }
}
.task-name {
  overflow-wrap: anywhere;
}
.choices {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
}
.date-row {
  display: flex;
  gap: 0.5rem;

  .text-input {
    flex: 1;
    min-width: 0;
    min-height: r.$touch-target;
    font-size: 16px;
  }
}
.cancel {
  align-self: flex-end;
}
</style>
