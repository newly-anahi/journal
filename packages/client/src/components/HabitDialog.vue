<script setup lang="ts">
import {
  Button,
  Choice,
  Confirm,
  Field,
  FormDialog,
  Icon,
  IconButton,
  TextInput,
} from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { computed, ref } from "vue";

import type { Habit } from "../api";
import { blockTime } from "../blockTime";
import { useAction } from "../composables/useAction";
import { useHabits } from "../composables/useHabits";
import { useNotifications } from "../composables/useNotifications";
import { isTime, sortByTime } from "../notifications";
import { reminderAvailable } from "../shell";
import PhoneHabitWeeks from "./PhoneHabitWeeks.vue";

const DAY_CHOICES = [1, 2, 3, 4, 5, 6, 7].map((days) => ({
  value: days,
  label: String(days),
}));

// Mounted only while open, so the drafts start from the habit each time.
// Without a habit it adds one.
const props = defineProps<{
  habit?: Habit;
  showBlockTime?: boolean;
  showWeeks?: boolean;
}>();

const emit = defineEmits<{ close: [] }>();

const { createHabit, updateHabit, removeHabit } = useHabits();
const { error, attempt, attemptOnce } = useAction();

const name = ref(props.habit?.text ?? "");
const minimum = ref(props.habit?.minimum ?? "");
const timesPerWeek = ref(props.habit?.times_per_week ?? 7);

// ============= Notify =============

const { notifications, setHabitNotifications, removeHabitFromNotifications } =
  useNotifications();

// A stopped habit never notifies.
const canNotify = reminderAvailable && props.habit?.active !== false;
const choices = computed(() => sortByTime(notifications.value));
const chosen = ref(
  notifications.value
    .filter((n) => props.habit && n.habitIds.includes(props.habit.id))
    .map((n) => n.id),
);
// The time of a new one for this habit alone, null until asked for.
const anotherTime = ref<string | null>(null);

function notify(habitId: string) {
  const time = anotherTime.value;
  const added = time !== null && isTime(time) ? time : null;
  setHabitNotifications(habitId, chosen.value, added);
}

// ============= Saving =============

const saving = ref(false);

// `active` stops or starts it, saving what's typed too.
async function save(active?: boolean) {
  const text = name.value.trim();

  const smallest = minimum.value.trim();
  const body = {
    text,
    minimum: smallest === "" ? null : smallest,
    times_per_week: timesPerWeek.value,
  };
  const id = props.habit?.id;
  // A new habit has one only once it's saved.
  let savedId = id;

  saving.value = true;
  const saved = await attemptOnce(id ?? "new", async () => {
    if (id === undefined) savedId = (await createHabit(body)).id;
    else await updateHabit(id, { ...body, active });
  });
  saving.value = false;
  if (!saved) return;

  if (canNotify) notify(savedId!);
  emit("close");
}

function block(text: string) {
  return attempt(() => blockTime(text));
}

async function remove(id: string) {
  const removed = await attemptOnce(id, () => removeHabit(id));
  if (!removed) return;

  removeHabitFromNotifications(id);
  emit("close");
}
</script>

<template>
  <FormDialog
    :title="habit ? 'Edit habit' : 'New habit'"
    :saving="saving"
    :can-save="name.trim() !== ''"
    :error="error"
    @save="save()"
    @close="emit('close')"
  >
    <div class="habit-dialog">
      <PhoneHabitWeeks v-if="showWeeks && habit" :habit="habit" />
      <TextInput v-model="name" placeholder="Name" aria-label="Habit name" />
      <Field label="Smallest version that counts" optional>
        <TextInput v-model="minimum" />
      </Field>
      <Field label="Days per week" group>
        <Choice
          v-model="timesPerWeek"
          :options="DAY_CHOICES"
          label="Days per week"
        />
      </Field>
      <Field v-if="canNotify" label="Notify" group>
        <label
          v-for="notification in choices"
          :key="notification.id"
          class="choice-time"
        >
          <input v-model="chosen" type="checkbox" :value="notification.id" />
          {{ notification.time }}
          <span v-if="!notification.on" class="off">off</span>
        </label>
        <Button
          v-if="anotherTime === null"
          class="another"
          @click="anotherTime = ''"
        >
          + Another time
        </Button>
        <TextInput
          v-else
          v-model="anotherTime"
          type="time"
          aria-label="Another time"
        />
      </Field>
      <Button
        v-if="showBlockTime && habit"
        class="block"
        @click="block(habit.text)"
      >
        Block time
      </Button>
    </div>
    <template v-if="habit" #delete>
      <Confirm
        title="Delete this habit?"
        message="Its history is deleted too. Stop it instead to keep it."
        confirm-label="Delete"
        variant="danger"
      >
        <IconButton
          variant="danger"
          aria-label="Delete"
          @click="remove(habit.id)"
        >
          <Icon :icon="Trash2" :size="20" />
        </IconButton>
      </Confirm>
    </template>
    <template v-if="habit" #action>
      <Button
        :disabled="saving || name.trim() === ''"
        @click="save(!habit.active)"
      >
        {{ habit.active ? "Stop" : "Start" }}
      </Button>
    </template>
  </FormDialog>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// The modal is teleported out of the phone layout, so sizes are set here.
.habit-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.habit-dialog .text-input {
  min-height: r.$touch-target;
  font-size: 16px;
}
.choice-time {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: r.$touch-target;

  input {
    width: 1.25rem;
    height: 1.25rem;
    accent-color: var(--color-accent);
  }
}
.another,
.block {
  justify-content: center;
  min-height: r.$touch-target;
}
.off {
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
</style>
