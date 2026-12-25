<script setup lang="ts">
import {
  Button,
  Confirm,
  FormDialog,
  TextArea,
  TextInput,
} from "@journal/ui-common";
import { DateTime } from "luxon";
import { nextTick, onMounted, ref, useTemplateRef, watch } from "vue";

import type { Task, UpdateTaskBody } from "../api";
import { type ChecklistItem, serializeChecklist } from "../checklist";
import { useAction } from "../composables/useAction";
import { blankToNull, taskChanges, useTasks } from "../composables/useTasks";
import { isGone } from "../errors";
import MapLink from "./MapLink.vue";

type DayChoice = "today" | "tomorrow" | "other" | "none";

const DAY_CHOICES: { value: DayChoice; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "tomorrow", label: "Tomorrow" },
  { value: "other", label: "Another day" },
  { value: "none", label: "No date" },
];

// A todo to edit, or none and the day a new one starts on.
// Mounted only while open.
const props = defineProps<{ task?: Task; day?: string }>();

const emit = defineEmits<{ close: []; added: [task: Task] }>();

const { createTask, latestTask, saveTask, removeTask } = useTasks();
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
const showDescription = ref(description.value !== "");
const showLocation = ref(location.value !== "");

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
const showChecklist = ref(boxes.value.length > 0);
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

// ============= Saving =============

function fields() {
  return {
    text: text.value.trim(),
    planned_date: choice.value === "none" ? null : date.value,
    description: blankToNull(description.value),
    location: blankToNull(location.value),
    checklist: filledItems(),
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
  saving.value = true;
  const saved = await attemptOnce(id, props.task ? edit : create);
  saving.value = false;
  if (saved) emit("close");
}

async function remove() {
  const removed = await attemptOnce(id, () => removeTask(id));
  if (removed) emit("close");
}

// A new todo starts in its box.
const textField = useTemplateRef("textField");
onMounted(() => {
  if (!props.task) textField.value?.querySelector("input")?.focus();
});
</script>

<template>
  <FormDialog
    :title="task ? 'Edit todo' : 'New todo'"
    :saving="saving"
    :can-save="text.trim() !== '' && (choice !== 'other' || date !== '')"
    :error="error"
    @save="save"
    @close="emit('close')"
  >
    <div class="phone-todo-dialog">
      <div ref="textField">
        <TextInput v-model="text" aria-label="Todo" />
      </div>

      <label v-if="showDescription" class="field">
        Description
        <TextArea v-model="description" rows="4" />
      </label>
      <button
        v-else
        type="button"
        class="unfold"
        @click="showDescription = true"
      >
        + Description
      </button>

      <template v-if="showLocation">
        <label class="field">
          Location
          <TextInput
            v-model="location"
            placeholder="Address, place or maps link"
          />
        </label>
        <MapLink v-if="location.trim() !== ''" :location="location" />
      </template>
      <button v-else type="button" class="unfold" @click="showLocation = true">
        + Location
      </button>

      <fieldset v-if="showChecklist" class="checklist">
        <legend>Checklist</legend>
        <div ref="itemList" class="boxes">
          <div v-for="(box, index) in boxes" :key="box.key" class="box">
            <TextInput
              v-model="box.text"
              :aria-label="`Item ${index + 1}`"
              @keydown.enter.stop="addBelow($event, index)"
            />
            <button
              v-if="index < boxes.length - 1"
              type="button"
              class="cross"
              :aria-label="`Remove item ${index + 1}`"
              @click="boxes.splice(index, 1)"
            >
              &#215;
            </button>
          </div>
        </div>
      </fieldset>
      <button v-else type="button" class="unfold" @click="showChecklist = true">
        + Checklist
      </button>

      <fieldset class="day">
        <legend>Day</legend>
        <div class="choices">
          <label
            v-for="option in DAY_CHOICES"
            :key="option.value"
            class="choice"
            :class="{ chosen: choice === option.value }"
          >
            <input
              type="radio"
              name="day"
              :checked="choice === option.value"
              @change="pick(option.value)"
            />
            {{ option.label }}
          </label>
        </div>
      </fieldset>
      <TextInput
        v-if="choice === 'other'"
        v-model="date"
        type="date"
        aria-label="Another day"
      />
    </div>
    <template v-if="task" #delete>
      <Confirm
        title="Delete this todo?"
        confirm-label="Delete"
        variant="danger"
      >
        <Button variant="danger" @click="remove">Delete</Button>
      </Confirm>
    </template>
  </FormDialog>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

// The modal is teleported out of the phone layout, so sizes are set here.
.phone-todo-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;

  .text-input,
  .text-area {
    width: 100%;
    min-width: 0;
    min-height: r.$touch-target;
    box-sizing: border-box;
    font-size: 16px;
  }

  .text-area {
    padding: 0.5rem;
    font-family: var(--font-sans);
  }
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
.unfold {
  @include p.link;
  align-self: flex-start;
}
.map-link {
  min-height: r.$touch-target;
}
.checklist,
.day {
  margin: 0;
  padding: 0;
  border: none;

  legend {
    padding: 0 0 0.5rem;
    font-size: 0.875rem;
    color: var(--color-text-muted);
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
.cross {
  @include p.link;
  justify-content: center;
  font-size: 1.25rem;
}
.choices {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.5rem;
}
.choice {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: r.$touch-target;
  padding: 0 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  cursor: pointer;

  &.chosen {
    border-color: var(--color-accent);
    font-weight: 600;
  }

  input {
    margin: 0;
    accent-color: var(--color-accent);
  }
}
</style>
