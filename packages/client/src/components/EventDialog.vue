<script setup lang="ts">
import {
  Alert,
  Choice,
  Field,
  FormDialog,
  Icon,
  IconButton,
  ListRow,
  PickDialog,
  Switch,
  TextInput,
  WeekdayPicker,
} from "@journal/ui-common";
import { DateTime } from "luxon";
import { Trash2 } from "lucide-vue-next";
import { computed, ref, watch } from "vue";

import type { JournalEvent } from "../api";
import { useAction } from "../composables/useAction";
import { tickHabit } from "../composables/useCalendarItems";
import { useEvents } from "../composables/useEvents";
import { habitTicks, useHabits } from "../composables/useHabits";
import { useNotifications } from "../composables/useNotifications";
import { useTasks } from "../composables/useTasks";
import { useToday } from "../composables/useToday";
import { shownTick } from "../drafts";
import { isGone } from "../errors";
import {
  firstDay,
  shiftDay,
  storedBody,
  toEventBody,
  untilBefore,
  weekdayOf,
} from "../journalEvents";
import { endAfter, lengthBetween } from "../notificationEnd";
import { isTime, MAX_NAME_LENGTH } from "../notifications";
import NotificationProblems from "./NotificationProblems.vue";
import PhoneTick from "./PhoneTick.vue";
import TimeSpanFields from "./TimeSpanFields.vue";

const NEW_MINUTES = 60;

type Kind = "event" | "todo" | "habit";
type Repeats = "once" | "weekly";

const KIND_CHOICES: { value: Kind; label: string }[] = [
  { value: "event", label: "Event" },
  { value: "todo", label: "Todo" },
  { value: "habit", label: "Habit" },
];
const REPEAT_CHOICES: { value: Repeats; label: string }[] = [
  { value: "once", label: "Once" },
  { value: "weekly", label: "Every week" },
];
const DELETE_CHOICES = [
  { id: "later", label: "This and later ones" },
  { id: "all", label: "All of them" },
];

// Mounted only while open. A new one starts on `day` at `at`, for an hour.
const props = defineProps<{
  event?: JournalEvent;
  /** The day of the one tapped. */
  on?: string;
  day: string;
  at: string;
  /** A new one starts as all day. */
  startsAllDay?: boolean;
}>();

const emit = defineEmits<{ close: [] }>();

const { saveEvent, removeEvent } = useEvents();
const { tasks, createTask, saveTask } = useTasks();
const { habits } = useHabits();
const { askToRing } = useNotifications();
const { error, attemptOnce } = useAction();
const today = useToday();

// Made once, so a save sent again is the same one.
const id = props.event?.id ?? crypto.randomUUID();
const todoId = crypto.randomUUID();

const storedHabit = props.event?.habit_id ?? null;
const kind = ref<Kind>(storedHabit === null ? "event" : "habit");

// ============= What it is =============

const name = ref(props.event?.name ?? "");
const habitId = ref(storedHabit ?? "");
// "" for a new todo.
const todoChoice = ref("");
const todoText = ref("");

const openTodos = computed(() =>
  tasks.value.filter((task) => task.done_date === null),
);
// A stopped one stays listed on its own event.
const habitChoices = computed(() =>
  habits.value.filter((h) => h.active || h.id === storedHabit),
);

// ============= When =============

const startTime = props.event?.time ?? props.at;

const allDay = ref(
  props.event === undefined
    ? (props.startsAllDay ?? false)
    : props.event.time === null,
);
const date = ref(props.event?.start_date ?? props.day);
const lastDate = ref(props.event?.end_date ?? date.value);
const time = ref(startTime);
const end = ref(endAfter(startTime, props.event?.minutes ?? NEW_MINUTES));
const repeats = ref<Repeats>(props.event?.days ? "weekly" : "once");
const days = ref(props.event?.days ?? [weekdayOf(props.day)]);
const notifies = ref(props.event?.notifies ?? true);
const untilDate = props.event?.until_date ?? null;

const isDate = (value: string) => {
  return DateTime.fromFormat(value, "yyyy-MM-dd", { zone: "utc" }).isValid;
};

// The last day moves with the first, keeping the length.
let start = date.value;
watch(date, (next) => {
  if (!isDate(next)) return;

  const moved = DateTime.fromISO(next).diff(DateTime.fromISO(start), "days");
  if (isDate(lastDate.value)) {
    lastDate.value = shiftDay(lastDate.value, Math.round(moved.days));
  }
  start = next;
});

const isTodo = computed(() => kind.value === "todo");
const isAllDay = computed(() => !isTodo.value && allDay.value);
const isWeekly = computed(() => !isTodo.value && repeats.value === "weekly");
const hasLastDay = computed(() => isAllDay.value && !isWeekly.value);
const dayLabel = computed(() => {
  if (isWeekly.value) return "From";

  return hasLastDay.value ? "First day" : "Day";
});

const fallsOnNoDay = computed(() => {
  if (!isWeekly.value || days.value.length === 0 || !isDate(date.value)) {
    return false;
  }
  const event = {
    start_date: date.value,
    days: days.value,
    until_date: untilDate,
  };

  return firstDay(event) === null;
});

// ============= Saving =============

const hasWhat = computed(() => {
  if (kind.value === "event") return name.value.trim() !== "";
  if (kind.value === "habit") return habitId.value !== "";

  return todoChoice.value !== "" || todoText.value.trim() !== "";
});
const hasWhen = computed(() => {
  if (!isDate(date.value)) return false;
  if (hasLastDay.value) {
    return isDate(lastDate.value) && lastDate.value >= date.value;
  }
  if (isAllDay.value) return true;

  return isTime(time.value) && isTime(end.value) && end.value !== time.value;
});
const hasDays = computed(
  () => !isWeekly.value || (days.value.length > 0 && !fallsOnNoDay.value),
);
const canSave = computed(() => hasWhat.value && hasWhen.value && hasDays.value);

const saving = ref(false);
const deleting = ref(false);

const typedName = () => {
  return name.value.trim().slice(0, MAX_NAME_LENGTH).trim();
};

const eventBody = () => {
  const isHabit = kind.value === "habit";

  return toEventBody({
    name: isHabit ? null : typedName(),
    habit_id: isHabit ? habitId.value : null,
    date: date.value,
    lastDate: lastDate.value,
    allDay: allDay.value,
    time: time.value,
    end: end.value,
    weekly: isWeekly.value,
    days: days.value,
    notifies: notifies.value,
    until_date: untilDate,
  });
};

// Says in words what a save found gone.
const sayingGone = async (message: string, save: Promise<unknown>) => {
  try {
    await save;
  } catch (e) {
    if (!isGone(e)) throw e;

    throw new Error(message, { cause: e });
  }
};

const saveTodo = () => {
  const planned_date = date.value;
  const timing = {
    time: time.value,
    minutes: lengthBetween(time.value, end.value)!,
    notifies: notifies.value,
  };
  if (todoChoice.value === "") {
    const text = todoText.value.trim();
    return createTask({ id: todoId, text, planned_date, timing });
  }

  const saved = saveTask(todoChoice.value, { planned_date, timing });
  return sayingGone("This todo was deleted.", saved);
};

const saveOwn = () => {
  return sayingGone("This habit was deleted.", saveEvent(id, eventBody()));
};

// Whether this save turns a ring on.
const turnsOn = () => {
  if (isTodo.value) {
    const chosen = tasks.value.find((t) => t.id === todoChoice.value);
    return notifies.value && !chosen?.timing?.notifies;
  }

  return eventBody().notifies && !props.event?.notifies;
};

// A dialog closed meanwhile emits nothing.
async function submit() {
  const rings = turnsOn();

  saving.value = true;
  const saved = await attemptOnce("save", isTodo.value ? saveTodo : saveOwn);
  saving.value = false;
  if (!saved) return;

  // Not awaited: Android's prompt would hold the dialog open.
  if (rings) void askToRing();
  emit("close");
}

// ============= Deleting =============

const isStoredWeekly = props.event !== undefined && props.event.days !== null;
const askingWhich = ref(false);

async function remove(deletion: () => Promise<unknown>) {
  if (deleting.value) return;

  deleting.value = true;
  const removed = await attemptOnce("delete", deletion);
  deleting.value = false;
  if (removed) emit("close");
}

function removeChosen(choice: string) {
  askingWhich.value = false;
  const { event } = props;
  const until =
    choice === "later" && event !== undefined
      ? untilBefore(event, props.on ?? event.start_date)
      : null;
  if (event === undefined || until === null) {
    return remove(() => removeEvent(id));
  }

  const body = { ...storedBody(event), until_date: until };
  return remove(() =>
    sayingGone("This habit was deleted.", saveEvent(id, body)),
  );
}

// ============= Done =============

// A day to come can't be ticked, nor a stopped habit.
const doneHabit = computed(() => {
  const habit = habits.value.find((h) => h.id === storedHabit);
  const on = props.on;
  if (!habit?.active || on === undefined || on > today.value) return null;

  const stored = habit.done_dates.includes(on);
  const done = shownTick(habitTicks, `${habit.id}/${on}`, stored);

  return { id: habit.id, on, done };
});
</script>

<template>
  <FormDialog
    :title="event ? 'Edit event' : 'New event'"
    :saving="saving"
    :deleting="deleting"
    :deletes="
      event && !isStoredWeekly ? { title: 'Delete this event?' } : undefined
    "
    :can-save="canSave"
    :error="error"
    :focus-first="!event"
    @save="submit"
    @delete="remove(() => removeEvent(id))"
    @close="emit('close')"
  >
    <template v-if="isStoredWeekly" #action>
      <IconButton
        variant="danger"
        aria-label="Delete"
        @click="askingWhich = true"
      >
        <Icon :icon="Trash2" :size="20" />
      </IconButton>
    </template>

    <!-- Stops here: a tick is saved at once, nothing to discard. -->
    <div v-if="doneHabit" @click.stop @input.stop>
      <ListRow>
        <template #start>
          <PhoneTick
            :checked="doneHabit.done"
            label="Done"
            round
            @change="tickHabit(doneHabit.id, doneHabit.on, $event)"
          />
        </template>
        Done
      </ListRow>
    </div>

    <p v-if="isStoredWeekly" class="note">
      A change here is for all of them, past days too.
    </p>

    <Field v-if="!event" label="Kind" group>
      <Choice v-model="kind" :options="KIND_CHOICES" label="Kind" />
    </Field>

    <Field v-if="kind === 'event'" label="Name">
      <TextInput v-model="name" :maxlength="MAX_NAME_LENGTH" />
    </Field>
    <Field v-else-if="kind === 'habit'" label="Habit">
      <select v-model="habitId" class="pick">
        <option value="" disabled>
          {{ habitChoices.length === 0 ? "No habits yet" : "Pick a habit" }}
        </option>
        <option v-for="habit in habitChoices" :key="habit.id" :value="habit.id">
          {{ habit.text }}
        </option>
      </select>
    </Field>
    <template v-else>
      <Field label="Todo">
        <select v-model="todoChoice" class="pick">
          <option value="">New todo</option>
          <option v-for="task in openTodos" :key="task.id" :value="task.id">
            {{ task.text }}
          </option>
        </select>
      </Field>
      <Field v-if="todoChoice === ''" label="Name">
        <TextInput v-model="todoText" />
      </Field>
    </template>

    <ListRow v-if="!isTodo">
      All day
      <template #end>
        <Switch :checked="allDay" label="All day" @change="allDay = $event" />
      </template>
    </ListRow>
    <TimeSpanFields
      v-if="!isAllDay"
      v-model:time="time"
      v-model:end="end"
      end-label="End"
    />

    <Field :label="dayLabel">
      <TextInput v-model="date" type="date" />
    </Field>
    <Field v-if="hasLastDay" label="Last day">
      <TextInput v-model="lastDate" type="date" />
    </Field>

    <template v-if="!isTodo">
      <Field label="How often" group>
        <Choice v-model="repeats" :options="REPEAT_CHOICES" label="How often" />
      </Field>
      <WeekdayPicker v-if="isWeekly" v-model="days" />
      <Alert v-if="fallsOnNoDay">That falls on no day</Alert>
    </template>

    <template v-if="!isAllDay">
      <ListRow>
        Notify
        <template #end>
          <Switch
            :checked="notifies"
            label="Notify"
            @change="notifies = $event"
          />
        </template>
      </ListRow>
      <!-- A tap stops here: its buttons change nothing to discard. -->
      <div v-if="notifies" class="problems" @click.stop>
        <NotificationProblems />
      </div>
    </template>
  </FormDialog>
  <PickDialog
    v-if="askingWhich"
    title="Delete which?"
    :options="DELETE_CHOICES"
    @pick="removeChosen"
    @close="askingWhich = false"
  />
</template>

<style scoped lang="scss">
@use "@journal/ui-common/mixins" as m;

// The look of the form's other boxes.
.pick {
  @include m.box;
}
.note {
  @include m.note;
  margin: 0;
}
// No box of its own, so no gap while nothing is wrong.
.problems {
  display: contents;
}
</style>
