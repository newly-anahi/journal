<script setup lang="ts">
import {
  Button,
  Choice,
  Field,
  FormDialog,
  Icon,
  IconButton,
  ListRow,
  Switch,
  TextInput,
} from "@journal/ui-common";
import { Trash2 } from "lucide-vue-next";
import { DateTime } from "luxon";
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";

import type { Task, UpdateTaskBody } from "../api";
import { type ChecklistItem, serializeChecklist } from "../checklist";
import { useAction } from "../composables/useAction";
import { tickTodo } from "../composables/useCalendarItems";
import { useNotifications } from "../composables/useNotifications";
import { blankToNull, taskChanges, useTasks } from "../composables/useTasks";
import { clockTimeAt } from "../dates";
import { isGone } from "../errors";
import { endAfter, lengthBetween } from "../notificationEnd";
import { isTime } from "../notifications";
import NotificationProblems from "./NotificationProblems.vue";
import PhoneDetailsFields from "./PhoneDetailsFields.vue";
import PhoneTick from "./PhoneTick.vue";
import TimeSpanFields from "./TimeSpanFields.vue";

type DayChoice = "today" | "tomorrow" | "other" | "none";

const DAY_CHOICES: { value: DayChoice; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "tomorrow", label: "Tomorrow" },
  { value: "other", label: "Pick a day" },
  { value: "none", label: "No date" },
];

// A todo to edit, or none and the day a new one starts on.
// Mounted only while open.
const props = defineProps<{
  task?: Task;
  day?: string;
  /** Has a "Done" of its own, saved at once. */
  tickable?: boolean;
}>();

const emit = defineEmits<{ close: []; added: [task: Task] }>();

const { tasks, createTask, latestTask, saveTask, removeTask } = useTasks();
const { askToRing } = useNotifications();
const { error, attemptOnce } = useAction();

// Made once, so a create sent again is the same todo.
const id = props.task?.id ?? crypto.randomUUID();
const start = props.task === undefined ? undefined : latestTask(props.task);

const dayFromNow = (days: number): string => {
  return DateTime.now().plus({ days }).toISODate();
};

const choiceOf = (day: string | null): DayChoice => {
  if (day === null) return "none";
  if (day === dayFromNow(0)) return "today";

  return day === dayFromNow(1) ? "tomorrow" : "other";
};

const startDay =
  start === undefined ? (props.day ?? dayFromNow(0)) : start.planned_date;

const text = ref(start?.text ?? "");
const description = ref(start?.description ?? "");
const location = ref(start?.location ?? "");

// ============= Checklist =============

type ItemBox = ChecklistItem & { key: number };

let lastKey = 0;
const boxOf = (item: ChecklistItem): ItemBox => {
  return { ...item, key: ++lastKey };
};
const emptyBox = (): ItemBox => {
  return boxOf({ text: "", done: false });
};

const boxes = ref((start?.checklist ?? []).map(boxOf));
const itemList = useTemplateRef("itemList");

// An empty box always waits at the end.
watch(
  () => boxes.value.at(-1)?.text,
  (last) => {
    if (last !== "") boxes.value.push(emptyBox());
  },
  { immediate: true },
);

async function addBelow(event: KeyboardEvent, index: number) {
  if (event.isComposing) return;
  event.preventDefault();

  const next = boxes.value.at(index + 1);
  // The waiting box has nothing to add below it.
  if (next === undefined && boxes.value[index]?.text === "") return;
  if (next?.text !== "") boxes.value.splice(index + 1, 0, emptyBox());

  await nextTick();
  const inputs = itemList.value?.querySelectorAll<HTMLInputElement>("input");
  inputs?.[index + 1]?.focus();
}

// Blank ones are left out.
function filledItems(): ChecklistItem[] {
  const items = boxes.value.map(({ text, done }) => ({
    text: text.trim(),
    done,
  }));
  return items.filter((item) => item.text !== "");
}

// ============= Day =============

const choice = ref(choiceOf(startDay));
// The date itself, so midnight can't change what gets saved. "" for none.
const date = ref(startDay ?? "");

function pick(next: DayChoice) {
  choice.value = next;

  if (next === "today") date.value = dayFromNow(0);
  else if (next === "tomorrow") date.value = dayFromNow(1);
  else date.value = "";
}

// ============= Time =============

// Where an added time starts on a day but today, for an hour.
const NEW_TIME = "09:00";
const NEW_MINUTES = 60;

const startTiming = start?.timing ?? null;

const hasTime = ref(startTiming !== null);
const time = ref(startTiming?.time ?? NEW_TIME);
const end = ref(endAfter(time.value, startTiming?.minutes ?? NEW_MINUTES));
const notifies = ref(startTiming?.notifies ?? true);

// A todo with no day has no time.
const isTimed = computed(() => hasTime.value && choice.value !== "none");
const isTimeValid = computed(
  () =>
    !isTimed.value ||
    (isTime(time.value) && isTime(end.value) && end.value !== time.value),
);

function timingField() {
  if (!isTimed.value) return null;

  return {
    time: time.value,
    minutes: lengthBetween(time.value, end.value)!,
    notifies: notifies.value,
  };
}

// Today it starts at the next full hour, as a past one wouldn't ring.
function addTime() {
  const nextHour = Math.min(23, DateTime.now().hour + 1);
  const isToday = date.value === dayFromNow(0);

  time.value = isToday ? clockTimeAt(nextHour * 60) : NEW_TIME;
  end.value = endAfter(time.value, NEW_MINUTES);
  hasTime.value = true;
}

// ============= Done =============

const isTicked = computed(() => {
  const task = tasks.value.find((t) => t.id === id) ?? props.task;

  return task !== undefined && latestTask(task).done_date !== null;
});

// ============= Repeat =============

type Repeat = NonNullable<Task["repeat"]>;
type UnitChoice = Repeat["unit"] | "never";
type CountFrom = "fixed" | "done";
type Moved = "one" | "later";

const UNIT_CHOICES: { value: UnitChoice; label: string }[] = [
  { value: "never", label: "Never" },
  { value: "day", label: "Daily" },
  { value: "week", label: "Weekly" },
  { value: "month", label: "Monthly" },
];
const COUNT_FROM_CHOICES: { value: CountFrom; label: string }[] = [
  { value: "fixed", label: "On fixed days" },
  { value: "done", label: "After it's done" },
];
const MOVED_CHOICES: { value: Moved; label: string }[] = [
  { value: "one", label: "Move just this one" },
  { value: "later", label: "Move later ones too" },
];

// A done todo's repeat isn't changed here.
const isDone = start !== undefined && start.done_date !== null;
const startRepeat = start?.repeat ?? null;
const startOn = startRepeat?.on ?? null;

const unit = ref<UnitChoice>(startRepeat?.unit ?? "never");
const every = ref(String(startRepeat?.every ?? 1));
const countFrom = ref<CountFrom>(
  startRepeat !== null && startOn === null ? "done" : "fixed",
);
const moved = ref<Moved>("one");

const unitName = computed(() =>
  Number(every.value) === 1 ? unit.value : `${unit.value}s`,
);
const isEveryValid = computed(() => {
  const typed = every.value.trim();
  return /^\d+$/.test(typed) && Number(typed) >= 1 && Number(typed) <= 999;
});
const asksMoved = computed(
  () =>
    startOn !== null &&
    countFrom.value === "fixed" &&
    choice.value !== "none" &&
    date.value !== start?.planned_date,
);

// The fixed date to save, null to count from the day it's done.
function fixedOn(): string | null {
  if (choice.value === "none" || countFrom.value === "done") return null;
  if (startOn === null) return date.value;

  return asksMoved.value && moved.value === "later" ? date.value : startOn;
}

function repeatField(): Repeat | null {
  if (isDone) return startRepeat;
  if (unit.value === "never") return null;

  return { every: Number(every.value), unit: unit.value, on: fixedOn() };
}

// ============= Saving =============

const canSave = computed(() => {
  const hasDay = choice.value !== "other" || date.value !== "";
  const hasNumber = isDone || unit.value === "never" || isEveryValid.value;

  const hasText = text.value.trim() !== "";

  return hasText && hasDay && hasNumber && isTimeValid.value;
});

// Deleting a done one doesn't stop the next.
const deleteMessage =
  startRepeat !== null && !isDone ? "It won't repeat again." : undefined;

function fields() {
  return {
    text: text.value.trim(),
    planned_date: choice.value === "none" ? null : date.value,
    description: blankToNull(description.value),
    location: blankToNull(location.value),
    checklist: filledItems(),
    repeat: repeatField(),
    timing: timingField(),
  };
}

const initial = fields();

function changes(): UpdateTaskBody {
  const now = fields();
  const changed: UpdateTaskBody = {};

  if (now.text !== initial.text) changed.text = now.text;
  if (now.planned_date !== initial.planned_date) {
    changed.planned_date = now.planned_date;
  }
  if (now.description !== initial.description) {
    changed.description = now.description;
  }
  if (now.location !== initial.location) changed.location = now.location;
  if (
    serializeChecklist(now.checklist) !== serializeChecklist(initial.checklist)
  ) {
    changed.checklist = now.checklist;
  }
  if (JSON.stringify(now.repeat) !== JSON.stringify(initial.repeat)) {
    changed.repeat = now.repeat;
  }
  if (JSON.stringify(now.timing) !== JSON.stringify(initial.timing)) {
    changed.timing = now.timing;
  }

  return changed;
}

async function create() {
  const created = await createTask({ id, ...fields() });
  emit("added", created);
}

async function edit() {
  const changed = changes();
  const hasNothing = Object.keys(changed).length === 0;
  if (hasNothing && taskChanges.get(id) === undefined) return;

  try {
    await saveTask(id, changed);
  } catch (e) {
    if (!isGone(e)) throw e;

    throw new Error("This todo was deleted.", { cause: e });
  }
}

const saving = ref(false);

async function save() {
  const turnsOn = timingField()?.notifies && !initial.timing?.notifies;

  saving.value = true;
  const saved = await attemptOnce(id, props.task ? edit : create);
  saving.value = false;
  if (!saved) return;

  // Not awaited: Android's prompt would hold the dialog open.
  if (turnsOn) void askToRing();
  emit("close");
}

const deleting = ref(false);

async function remove() {
  deleting.value = true;
  const removed = await attemptOnce(id, () => removeTask(id));
  deleting.value = false;
  if (removed) emit("close");
}
</script>

<template>
  <FormDialog
    :title="task ? 'Edit todo' : 'New todo'"
    :saving="saving"
    :can-save="canSave"
    :error="error"
    :focus-first="!task"
    :deletes="task && { title: 'Delete this todo?', message: deleteMessage }"
    :deleting="deleting"
    @delete="remove"
    @save="save"
    @close="emit('close')"
  >
    <!-- Stops here: a tick is saved at once, nothing to discard. -->
    <div v-if="tickable" @click.stop @input.stop>
      <ListRow>
        <template #start>
          <PhoneTick
            :checked="isTicked"
            label="Done"
            @change="tickTodo(id, $event, dayFromNow(0))"
          />
        </template>
        Done
      </ListRow>
    </div>

    <Field label="Todo">
      <TextInput v-model="text" />
    </Field>

    <Field label="Day" group>
      <Choice
        :model-value="choice"
        :options="DAY_CHOICES"
        label="Day"
        @update:model-value="pick"
      />
      <TextInput
        v-if="choice === 'other'"
        v-model="date"
        type="date"
        aria-label="Pick a day"
      />
    </Field>

    <template v-if="choice !== 'none'">
      <Button v-if="!hasTime" @click="addTime">Add a time</Button>
      <template v-else>
        <TimeSpanFields v-model:time="time" v-model:end="end" end-label="End" />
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
        <Button @click="hasTime = false">Remove the time</Button>
      </template>
    </template>

    <Field v-if="!isDone" label="Repeat" group>
      <Choice v-model="unit" :options="UNIT_CHOICES" label="Repeat" />
      <template v-if="unit !== 'never'">
        <label class="every">
          Every
          <TextInput v-model="every" inputmode="numeric" />
          {{ unitName }}
        </label>
        <Choice
          v-if="choice !== 'none'"
          v-model="countFrom"
          :options="COUNT_FROM_CHOICES"
          label="Count from"
        />
        <Choice
          v-if="asksMoved"
          v-model="moved"
          :options="MOVED_CHOICES"
          label="Which ones move"
        />
      </template>
    </Field>

    <PhoneDetailsFields
      v-model:description="description"
      v-model:location="location"
    />

    <Field label="Checklist" group>
      <div ref="itemList" class="boxes">
        <div v-for="(box, index) in boxes" :key="box.key" class="box">
          <PhoneTick
            v-if="index < boxes.length - 1"
            :checked="box.done"
            :label="`Item ${index + 1} done`"
            @change="box.done = $event"
          />
          <span v-else class="no-tick" />
          <TextInput
            v-model="box.text"
            :placeholder="index < boxes.length - 1 ? '' : 'Item'"
            :aria-label="`Item ${index + 1}`"
            @keydown.enter.stop="addBelow($event, index)"
          />
          <IconButton
            v-if="index < boxes.length - 1"
            variant="danger"
            :aria-label="`Delete item ${index + 1}`"
            @click="boxes.splice(index, 1)"
          >
            <Icon :icon="Trash2" :size="18" />
          </IconButton>
        </div>
      </div>
    </Field>
  </FormDialog>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// No box of its own, so no gap while nothing is wrong.
.problems {
  display: contents;
}
.every {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;

  .text-input {
    width: 4rem;
  }
}
.boxes {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.box {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
// As wide as a tick between its margins.
.no-tick {
  flex-shrink: 0;
  width: calc(#{r.$touch-target} - 1.5rem);
}
</style>
