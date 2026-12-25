<script setup lang="ts">
import { addOverlay, Button, TextInput } from "@journal/ui-common";
import { DateTime } from "luxon";
import { nextTick, onUnmounted, ref, useTemplateRef, watch } from "vue";
import { useRoute } from "vue-router";

import { addNewTodo, newTodo, useNewTodo } from "../composables/useNewTodo";
import { useToday } from "../composables/useToday";
import PhoneNotSaved from "./PhoneNotSaved.vue";

// "Add a todo", opening in place. `isListed` says whether the screen shows one.
const props = defineProps<{ isListed: (id: string) => boolean }>();

// A todo for today that failed from another screen, when today was ahead.
const { add: addToDay, hasFailed } = useNewTodo();
const today = useToday();

// Text kept from before shows at once.
const open = ref(newTodo.text !== "");
// The last one added isn't listed here.
const elsewhere = ref(false);
const box = useTemplateRef("box");

let overlay: ReturnType<typeof addOverlay> | undefined;

function close() {
  open.value = false;
}

watch(
  open,
  async (isOpen, wasOpen) => {
    overlay?.remove();
    overlay = isOpen ? addOverlay(close) : undefined;
    elsewhere.value = false;
    // Not on mount: kept text mustn't raise the keyboard.
    if (!isOpen || wasOpen === undefined) return;

    await nextTick();
    box.value?.querySelector("input")?.focus();
  },
  { immediate: true },
);

onUnmounted(() => overlay?.remove());

// A question opens over the day, which stays mounted: Back must not land here.
const route = useRoute();
watch(() => route.name, close);

// Bumped to empty the date box: it keeps what was picked.
const dateBox = ref(0);

async function add(plannedDate: string | null) {
  elsewhere.value = false;
  // A day tapped first asks for the text.
  if (newTodo.text.trim() === "") {
    box.value?.querySelector("input")?.focus();
    return;
  }
  const created = await addNewTodo(plannedDate);
  if (created) elsewhere.value = !props.isListed(created.id);
}

function addToday() {
  return add(DateTime.now().toISODate());
}

function addTomorrow() {
  return add(DateTime.now().plus({ days: 1 }).toISODate());
}

async function addTyped(value: string) {
  if (value === "") return;

  await add(value);
  dateBox.value++;
}
</script>

<template>
  <div ref="box" class="phone-add-todo">
    <button v-if="!open" type="button" class="opener" @click="open = true">
      <span class="plus" aria-hidden="true">+</span>
      <span>Add a todo</span>
    </button>
    <div v-else class="form" @keydown.esc="close">
      <TextInput
        v-model="newTodo.text"
        aria-label="New todo"
        @keyup.enter="addToday"
      />
      <p class="label">Add it to</p>
      <div class="choices">
        <Button variant="accent" :disabled="newTodo.saving" @click="addToday">
          Today
        </Button>
        <Button :disabled="newTodo.saving" @click="addTomorrow"
          >Tomorrow</Button
        >
        <Button :disabled="newTodo.saving" @click="add(null)">No date</Button>
      </div>
      <label class="another">
        Another day
        <TextInput
          :key="dateBox"
          model-value=""
          type="date"
          :min="DateTime.now().toISODate()"
          :disabled="newTodo.saving"
          @update:model-value="addTyped"
        />
      </label>
      <p v-if="newTodo.saving" class="label" role="status">Saving...</p>
      <p v-if="elsewhere" class="label" role="status">
        Added. It's in All todos
      </p>
    </div>
    <PhoneNotSaved
      v-if="newTodo.failed && newTodo.text.trim() !== ''"
      @retry="add(newTodo.plannedDate)"
    />
    <PhoneNotSaved v-if="hasFailed(today)" @retry="addToDay(today)" />
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

.opener {
  @include p.bare;
  @include p.row;
  color: var(--color-text-muted);
}
.plus {
  width: 22px;
  color: var(--color-accent-strong);
  font-size: 1.25rem;
  text-align: center;
}
.form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-block: 0.75rem;

  .text-input {
    min-width: 0;
    min-height: r.$touch-target;
    font-size: 16px;
  }

  .button {
    justify-content: center;
  }
}
.label {
  @include p.note;
  margin: 0;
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
  font-size: 0.875rem;

  .text-input {
    flex: 1;
  }
}
</style>
