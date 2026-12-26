<script setup lang="ts">
import {
  Button,
  Chip,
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
import { useAction } from "../composables/useAction";
import { useHabits } from "../composables/useHabits";
import { useNotifications } from "../composables/useNotifications";
import { sortByTime } from "../notifications";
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
  showWeeks?: boolean;
}>();

const emit = defineEmits<{ close: [] }>();

// Made once, so a create sent again is the same habit.
const newId = crypto.randomUUID();

const { createHabit, updateHabit, removeHabit } = useHabits();
const { error, attemptOnce } = useAction();

const name = ref(props.habit?.text ?? "");
const minimum = ref(props.habit?.minimum ?? "");
const timesPerWeek = ref(props.habit?.times_per_week ?? 7);

// ============= Notifications =============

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

function toggle(id: number) {
  chosen.value = chosen.value.includes(id)
    ? chosen.value.filter((c) => c !== id)
    : [...chosen.value, id];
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
    if (id === undefined)
      savedId = (await createHabit({ id: newId, ...body })).id;
    else await updateHabit(id, { ...body, active });
  });
  saving.value = false;
  if (!saved) return;

  if (canNotify) setHabitNotifications(savedId!, chosen.value);
  emit("close");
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
      <TextInput v-model="name" placeholder="Name" aria-label="Habit name" />
      <Field label="Smallest version that counts" optional>
        <TextInput v-model="minimum" />
      </Field>
      <Field label="Days a week" group>
        <Choice
          v-model="timesPerWeek"
          :options="DAY_CHOICES"
          label="Days a week"
        />
      </Field>
      <Field v-if="canNotify" label="Notifications" group>
        <p v-if="choices.length === 0" class="none">
          Make one in Settings first
        </p>
        <div v-else class="pills">
          <Chip
            v-for="notification in choices"
            :key="notification.id"
            :active="chosen.includes(notification.id)"
            :aria-pressed="chosen.includes(notification.id)"
            @click="toggle(notification.id)"
          >
            {{ notification.name }} {{ notification.time
            }}{{ notification.on ? "" : ", off" }}
          </Chip>
        </div>
      </Field>
      <PhoneHabitWeeks v-if="showWeeks && habit" :habit="habit" />
    </div>
    <template v-if="habit" #delete>
      <Confirm
        title="Delete this habit?"
        :message="
          habit.active
            ? 'Its history is deleted too. Stop it instead to keep it.'
            : 'Its history is deleted too.'
        "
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
@use "../styles/phone" as p;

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
.pills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
// A long name wraps inside its pill.
.pills .chip {
  flex-shrink: 1;
  max-width: 100%;
  overflow-wrap: anywhere;
}
.none {
  @include p.note;
  margin: 0;
}
</style>
