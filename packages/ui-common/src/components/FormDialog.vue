<script setup lang="ts">
import { ref } from "vue";

import Alert from "./Alert.vue";
import Button from "./Button.vue";
import Modal from "./Modal.vue";

// A form's title and fields, then one foot: delete, one more action,
// Cancel and Save. Mounted only while open.
const props = defineProps<{
  title: string;
  saving: boolean;
  canSave: boolean;
  error: string | null;
}>();

const emit = defineEmits<{ save: []; close: [] }>();

const typed = ref(false);
// Whether "Discard what you typed?" is open.
const asking = ref(false);

// A radio or a tick box: picking one isn't typing.
const isChoice = (input: HTMLInputElement): boolean => {
  return input.type === "radio" || input.type === "checkbox";
};

function onInput(e: Event) {
  if (e.target instanceof HTMLInputElement && isChoice(e.target)) return;

  typed.value = true;
}

function save() {
  if (!props.saving && props.canSave) emit("save");
}

// Enter in a single-line box saves.
function onEnter(e: KeyboardEvent) {
  if (!(e.target instanceof HTMLInputElement) || isChoice(e.target)) return;
  if (e.isComposing) return;

  e.preventDefault();
  save();
}

function leave() {
  if (typed.value) asking.value = true;
  else emit("close");
}
</script>

<template>
  <Modal :model-value="true" :label="title" @update:model-value="leave">
    <div class="form-dialog">
      <h2 class="title">{{ title }}</h2>
      <div class="fields" @input="onInput" @keydown.enter="onEnter">
        <slot />
      </div>
      <div class="foot">
        <Alert v-if="error !== null">{{ error }}</Alert>
        <div class="actions">
          <div class="others">
            <slot name="delete" />
            <slot name="action" />
          </div>
          <Button @click="leave">Cancel</Button>
          <Button variant="accent" :disabled="saving || !canSave" @click="save">
            {{ saving ? "Saving..." : "Save" }}
          </Button>
        </div>
      </div>
    </div>
  </Modal>
  <Modal v-model="asking" label="Discard what you typed?">
    <div class="form-dialog-discard">
      <h2 class="title">Discard what you typed?</h2>
      <div class="actions">
        <Button @click="asking = false">Keep editing</Button>
        <Button variant="danger" @click="emit('close')">Discard</Button>
      </div>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "../styles/responsive" as r;

.form-dialog,
.form-dialog-discard {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  color: var(--color-text);
}
.title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 1.25rem;
}
.fields {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
// Stays in view while the fields scroll.
// Reaches into Modal's padding, so nothing shows under it.
.foot {
  position: sticky;
  bottom: -1.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: -1.5rem;
  padding-block: 0.75rem 1.5rem;
  background: var(--color-surface-raised);
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.25rem;

  // All four fit one row of 280px.
  :deep(.button) {
    justify-content: center;
    min-height: r.$touch-target;
    padding-inline: 0.5rem;
  }

  :deep(.icon-button) {
    width: r.$touch-target;
    height: r.$touch-target;
  }
}
.others {
  display: flex;
  gap: 0.25rem;
  margin-right: auto;
}
</style>
