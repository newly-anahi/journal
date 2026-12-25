<script setup lang="ts">
import {
  Alert,
  Button,
  Confirm,
  Modal,
  TagChip,
  TextInput,
} from "@journal/ui-common";
import { ref } from "vue";

import type { Habit } from "../api";
import { blockTime } from "../blockTime";
import { useAction } from "../composables/useAction";
import { useHabits } from "../composables/useHabits";

const DAY_CHOICES = [1, 2, 3, 4, 5, 6, 7];

// Mounted only while open, so the drafts start from the habit each time.
// Without a habit it adds one.
const props = defineProps<{ habit?: Habit; showBlockTime?: boolean }>();

const emit = defineEmits<{ close: [] }>();

const { createHabit, updateHabit, removeHabit } = useHabits();
const { error, attempt, attemptOnce } = useAction();

const name = ref(props.habit?.text ?? "");
const minimum = ref(props.habit?.minimum ?? "");
const timesPerWeek = ref(props.habit?.times_per_week ?? 7);

const saving = ref(false);

async function save() {
  const text = name.value.trim();
  if (text === "" || saving.value) return;

  const smallest = minimum.value.trim();
  const body = {
    text,
    minimum: smallest === "" ? null : smallest,
    times_per_week: timesPerWeek.value,
  };
  const id = props.habit?.id;

  saving.value = true;
  const saved = await attemptOnce(id ?? "new", () =>
    id === undefined ? createHabit(body) : updateHabit(id, body),
  );
  saving.value = false;
  if (saved) emit("close");
}

function block(text: string) {
  return attempt(() => blockTime(text));
}

async function remove(id: string) {
  const removed = await attemptOnce(id, () => removeHabit(id));
  if (removed) emit("close");
}
</script>

<template>
  <Modal :model-value="true" @update:model-value="emit('close')">
    <div class="habit-form">
      <TextInput
        v-model="name"
        placeholder="Name"
        aria-label="Habit name"
        @keyup.enter="save"
      />
      <span class="field-label">Smallest version that counts (optional)</span>
      <TextInput
        v-model="minimum"
        aria-label="Smallest version that counts (optional)"
        @keyup.enter="save"
      />
      <span class="field-label">Days per week</span>
      <div class="days" role="group" aria-label="Days per week">
        <TagChip
          v-for="days in DAY_CHOICES"
          :key="days"
          :active="days === timesPerWeek"
          :aria-pressed="days === timesPerWeek"
          @click="timesPerWeek = days"
        >
          {{ days }}
        </TagChip>
      </div>
      <Button
        v-if="showBlockTime && habit"
        class="block"
        @click="block(habit.text)"
      >
        Block time
      </Button>
      <Alert v-if="error !== null">{{ error }}</Alert>
      <div class="actions">
        <Confirm
          v-if="habit"
          title="Delete this habit?"
          message="Its history is deleted too."
          confirm-label="Delete"
          variant="danger"
        >
          <Button class="delete" variant="danger" @click="remove(habit.id)">
            Delete
          </Button>
        </Confirm>
        <Button @click="emit('close')">Cancel</Button>
        <Button
          variant="accent"
          :disabled="saving || name.trim() === ''"
          @click="save"
        >
          {{ saving ? "Saving..." : "Save" }}
        </Button>
      </div>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// The modal is teleported out of the phone layout, so sizes are set here.
.habit-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  color: var(--color-text);
}
.habit-form .text-input {
  min-height: r.$touch-target;
  font-size: 16px;
}
.block {
  justify-content: center;
  min-height: r.$touch-target;
}
.field-label {
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
.days {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 0.25rem;

  .tag-chip {
    justify-content: center;
    min-height: r.$touch-target;
    padding: 0;
    font-size: 0.875rem;
  }
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;

  .button {
    min-height: r.$touch-target;
  }

  .delete {
    margin-right: auto;
  }
}
</style>
