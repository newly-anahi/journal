<script setup lang="ts">
import { Button, FormDialog } from "@journal/ui-common";
import { computed, ref } from "vue";

import { useAction } from "../composables/useAction";
import { useTasks } from "../composables/useTasks";
import { useToday } from "../composables/useToday";
import { formatDayOfMonth, formatShortDay } from "../dates";
import { isGone } from "../errors";
import { waitingTasks } from "../weekReview";
import PhoneTodoDialog from "./PhoneTodoDialog.vue";

// Adds todos to one day: a new one, or ones waiting for a day. Mounted only while open.
const props = defineProps<{ date: string }>();

const emit = defineEmits<{ close: [] }>();

const { tasks, saveTask, reloadTasks } = useTasks();
const { error, attempt } = useAction();
const today = useToday();

// Whether the dialog for a new todo is open over this one.
const adding = ref(false);

const waiting = computed(() => waitingTasks(tasks.value, today.value));

const ticked = ref(new Set<string>());
const picked = computed(() =>
  waiting.value.filter((task) => ticked.value.has(task.id)),
);

function toggle(id: string) {
  if (!ticked.value.delete(id)) ticked.value.add(id);
}

const saving = ref(false);

// Those saved leave the list, those that failed stay ticked.
async function giveDay() {
  const results = await Promise.allSettled(
    picked.value.map((task) => saveTask(task.id, { planned_date: props.date })),
  );
  const reasons = results.flatMap((r) =>
    r.status === "rejected" ? [r.reason] : [],
  );
  // One deleted elsewhere leaves the list too.
  if (reasons.some(isGone)) await reloadTasks();
  if (reasons.length > 0) throw reasons[0];
}

async function save() {
  saving.value = true;
  const saved = await attempt(giveDay);
  saving.value = false;
  if (saved) emit("close");
}
</script>

<template>
  <FormDialog
    :title="formatDayOfMonth(date)"
    :saving="saving"
    :can-save="picked.length > 0"
    :error="error"
    @save="save"
    @close="emit('close')"
  >
    <div class="phone-plan-day-dialog">
      <Button @click="adding = true">New todo</Button>
      <div v-if="waiting.length > 0">
        <label v-for="task in waiting" :key="task.id" class="todo">
          <input
            type="checkbox"
            :checked="ticked.has(task.id)"
            :disabled="saving"
            @change="toggle(task.id)"
          />
          <span class="text">{{ task.text }}</span>
          <small v-if="task.planned_date !== null" class="day">
            {{ formatShortDay(task.planned_date) }}
          </small>
        </label>
      </div>
    </div>
  </FormDialog>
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

  .button {
    justify-content: center;
    min-height: r.$touch-target;
  }
}
.todo {
  @include p.row;
  cursor: pointer;

  &:not(:last-child) {
    border-bottom: 1px solid var(--color-border-soft);
  }

  input {
    flex-shrink: 0;
    width: 1.25rem;
    height: 1.25rem;
    margin: 0;
    accent-color: var(--color-accent);
  }
}
.text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.day {
  @include p.note;
  flex-shrink: 0;
}
</style>
