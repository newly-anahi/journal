<script setup lang="ts">
import {
  Choice,
  FormDialog,
  type FormRowSpec,
  FormRows,
  GrowingText,
  Icon,
  IconButton,
  PickInput,
  TextInput,
} from "@journal/ui-common";
import {
  Bell,
  Clock,
  ListChecks,
  Repeat as RepeatIcon,
  Trash2,
} from "lucide-vue-next";
import { DateTime } from "luxon";
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";

import type { Task, UpdateTaskBody } from "../api";
import { type ChecklistItem, serializeChecklist } from "../checklist";
import { useAction } from "../composables/useAction";
import {
  type NewItem,
  type RepeatUnit,
  useNewItem,
} from "../composables/useNewItem";
import { useNotifications } from "../composables/useNotifications";
import { blankToNull, taskChanges, useTasks } from "../composables/useTasks";
import { formatDayOfMonth, formatTimeRange } from "../dates";
import { isGone } from "../errors";
import { descriptionRow, locationRow } from "../formRowSpecs";
import { isCount, nextQuarterHour, repeatWords } from "../formValues";
import { endAfter, lengthBetween } from "../notificationEnd";
import { isTime } from "../notifications";
import MapLink from "./MapLink.vue";
import NotificationProblems from "./NotificationProblems.vue";
import NotifyFields from "./NotifyFields.vue";
import PhoneTick from "./PhoneTick.vue";
import RepeatFields from "./RepeatFields.vue";
import TimeSpanFields from "./TimeSpanFields.vue";

type DayChoice = "today" | "tomorrow" | "other" | "none";

// A todo to edit, or none and the day a new one starts on.
// Mounted only while open.
const props = defineProps<{
  task?: Task;
  day?: string;
  /** A new one starts with a time here. */
  at?: string;
  /** A new one's end, else an hour after it starts. */
  end?: string;
  /** What a new one shares with the other kinds. */
  item?: NewItem;
}>();

const emit = defineEmits<{ close: []; added: [task: Task] }>();

const { createTask, latestTask, saveTask, removeTask } = useTasks();
const { askToRing } = useNotifications();
const { error, attemptOnce } = useAction();

// Made once, so a create sent again is the same todo.
const id = props.task?.id ?? crypto.randomUUID();
const start = props.task === undefined ? undefined : latestTask(props.task);

const minutesNow = (): number => {
  const { hour, minute } = DateTime.now();

  return hour * 60 + minute;
};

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

function clearItems() {
  boxes.value = [emptyBox()];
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

// From the calendar over "Pick".
function pickDay(day: string) {
  choice.value = "other";
  date.value = day;
}

// A picked date is named on its choice.
const dayChoices = computed(() => {
  const isPicked = choice.value === "other" && date.value !== "";

  const choices: { value: DayChoice; label: string; isPicker?: boolean }[] = [
    { value: "today", label: "Today" },
    { value: "tomorrow", label: "Tomorrow" },
    {
      value: "other",
      label: isPicked ? formatDayOfMonth(date.value) : "Pick",
      isPicker: true,
    },
    { value: "none", label: "None" },
  ];

  return choices;
});

// ============= Time =============

const NEW_MINUTES = 60;

const startTiming = start?.timing ?? null;
// What the boxes hold until a time is added.
const firstTime =
  startTiming?.time ?? props.at ?? nextQuarterHour(minutesNow());

const hasTime = ref(startTiming !== null || props.at !== undefined);
const time = ref(firstTime);
const end = ref(
  props.end ?? endAfter(firstTime, startTiming?.minutes ?? NEW_MINUTES),
);
// Minutes before the start, null for no ring.
const before = ref(startTiming === null ? 0 : startTiming.notify_minutes);

// A todo with no day has no time.
const isTimed = computed(() => hasTime.value && choice.value !== "none");
const timeProblem = computed(() => {
  if (!isTimed.value) return undefined;
  if (!isTime(time.value)) return "Pick a start time";
  if (!isTime(end.value)) return "Pick an end time";

  return end.value === time.value
    ? "The end can't be the same as the start"
    : undefined;
});

function timingField() {
  if (!isTimed.value) return null;

  return {
    time: time.value,
    minutes: lengthBetween(time.value, end.value)!,
    notify_minutes: before.value,
  };
}

const timeFields = useTemplateRef("timeFields");

function addTime() {
  if (choice.value === "none") pick("today");
  // Hidden by "None" alone: it comes back as it was.
  if (hasTime.value) return;

  time.value = nextQuarterHour(minutesNow());
  end.value = endAfter(time.value, NEW_MINUTES);
  before.value = 0;
  hasTime.value = true;
}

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

const isEveryValid = computed(() => isCount(every.value));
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

// ============= Rows =============

const repeatValue = computed(() => {
  if (unit.value === "never") return "";
  if (!isEveryValid.value) return "Repeats";

  const isAfterDone = choice.value !== "none" && countFrom.value === "done";
  return repeatWords(Number(every.value), unit.value, isAfterDone);
});

const timeRow = computed((): FormRowSpec => {
  const isWhole = isTime(time.value) && isTime(end.value);
  const words = isWhole ? formatTimeRange(time.value, end.value) : "";

  return {
    key: "time",
    label: "Time",
    icon: Clock,
    value: isTimed.value ? words : "",
    problem: timeProblem.value,
    inPlace: true,
  };
});

const whenRows = computed((): FormRowSpec[] => {
  const notify = {
    key: "notify",
    label: "Notify",
    icon: Bell,
    value: "",
    stays: true,
    inPlace: true,
  };
  const isRepeatValid = unit.value === "never" || isEveryValid.value;
  const repeat = {
    key: "repeat",
    label: "Repeat",
    icon: RepeatIcon,
    value: repeatValue.value,
    problem: isRepeatValid ? undefined : "Every how many? From 1 to 999",
  };

  return [
    timeRow.value,
    ...(isTimed.value ? [notify] : []),
    ...(isDone ? [] : [repeat]),
  ];
});

const aboutRows = computed((): FormRowSpec[] => {
  const items = filledItems().map((item) => item.text);

  return [
    locationRow(location.value),
    descriptionRow(description.value),
    {
      key: "checklist",
      label: "Checklist",
      icon: ListChecks,
      value: items.join(", "),
      startsOpen: true,
    },
  ];
});

// The only row added here: its start is asked for at once.
async function onAdd(key: string) {
  if (key !== "time") return;

  addTime();
  await nextTick();
  timeFields.value?.openStart();
}

function onRemove(key: string) {
  if (key === "time") hasTime.value = false;
  if (key === "repeat") unit.value = "never";
  if (key === "location") location.value = "";
  if (key === "description") description.value = "";
  if (key === "checklist") clearItems();
}

// ============= Saving =============

const canSave = computed(() => {
  const hasDay = choice.value !== "other" || date.value !== "";
  const hasNumber = isDone || unit.value === "never" || isEveryValid.value;

  const hasText = text.value.trim() !== "";

  const isTimeValid = timeProblem.value === undefined;

  return hasText && hasDay && hasNumber && isTimeValid;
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
// Against the values, so a row opened and left is no change.
const isChanged = computed(
  () => JSON.stringify(fields()) !== JSON.stringify(initial),
);

const asks = useNewItem(props.item, "todo", isChanged, {
  name: text,
  day: computed({
    get: () => date.value,
    set: (day: string) => {
      date.value = day;
      choice.value = choiceOf(day);
    },
  }),
  isUndated: computed({
    get: () => choice.value === "none",
    set: (isUndated: boolean) => {
      if (isUndated) pick("none");
    },
  }),
  isTimed: hasTime,
  time,
  end,
  location,
  description,
  before,
  // A todo repeats by no year.
  unit: computed({
    get: (): RepeatUnit => unit.value,
    set: (next: RepeatUnit) => {
      if (next !== "year") unit.value = next;
    },
  }),
  every,
  countFrom,
  checklist: computed({
    get: filledItems,
    set: (items: ChecklistItem[]) => (boxes.value = items.map(boxOf)),
  }),
});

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
  const rings = (timingField()?.notify_minutes ?? null) !== null;
  // A new one has nothing on yet.
  const wasOn = (start?.timing?.notify_minutes ?? null) !== null;
  const turnsOn = rings && !wasOn;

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
    :changed="asks"
    :error="error"
    :focus-first="!task"
    :deletes="task && { title: 'Delete this todo?', message: deleteMessage }"
    :deleting="deleting"
    @delete="remove"
    @save="save"
    @close="emit('close')"
  >
    <slot name="kind" />

    <TextInput
      v-model="text"
      placeholder="What needs doing?"
      aria-label="Todo"
    />

    <FormRows :cards="[whenRows, aboutRows]" @add="onAdd" @remove="onRemove">
      <template #first>
        <Choice
          :model-value="choice"
          :options="dayChoices"
          label="Day"
          @update:model-value="pick"
        >
          <template #picker>
            <PickInput
              type="date"
              label="Pick a day"
              :model-value="choice === 'other' ? date : ''"
              @update:model-value="pickDay"
            />
          </template>
        </Choice>
        <Choice
          v-if="asksMoved && unit !== 'never'"
          v-model="moved"
          :options="MOVED_CHOICES"
          label="Which ones move"
        />
      </template>

      <template #time>
        <TimeSpanFields
          ref="timeFields"
          v-model:time="time"
          v-model:end="end"
        />
      </template>

      <template #notify>
        <NotifyFields
          v-model:before="before"
          :date="date"
          :time="time"
          :kept="startTiming?.notify_minutes ?? null"
        />
      </template>

      <template #repeat>
        <RepeatFields
          v-model:unit="unit"
          v-model:every="every"
          :options="UNIT_CHOICES"
        >
          <Choice
            v-if="choice !== 'none'"
            v-model="countFrom"
            :options="COUNT_FROM_CHOICES"
            label="Count from"
          />
        </RepeatFields>
      </template>

      <template #location>
        <TextInput
          v-model="location"
          placeholder="Address, place or maps link"
          aria-label="Location"
        />
      </template>
      <template #location-under>
        <MapLink v-if="location.trim() !== ''" :location="location" />
      </template>

      <template #description>
        <GrowingText v-model="description" aria-label="Description" />
      </template>

      <template #checklist>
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
      </template>
    </FormRows>

    <!-- Shown with its row closed too: nothing rings until it's fixed. -->
    <div v-if="isTimed && before !== null" class="problems">
      <NotificationProblems />
    </div>
  </FormDialog>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// No box of its own, so no gap while nothing is wrong.
.problems {
  display: contents;
}
// Under the row's value, past its icon.
.map-link {
  min-height: r.$touch-target;
  margin-left: 2rem;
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
