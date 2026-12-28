<script setup lang="ts">
import { Trash2 } from "lucide-vue-next";
import { onMounted, ref, useTemplateRef } from "vue";

import Alert from "./Alert.vue";
import AskDialog from "./AskDialog.vue";
import Button from "./Button.vue";
import Confirm from "./Confirm.vue";
import Icon from "./Icon.vue";
import IconButton from "./IconButton.vue";
import Modal from "./Modal.vue";

// A form's title and fields, then one foot: delete, one more action,
// Cancel and Save. Mounted only while open.
const TEXT_FIELDS = [
  "textarea",
  "input:not([type])",
  'input[type="text"]',
  'input[type="password"]',
].join(", ");

const props = withDefaults(
  defineProps<{
    title: string;
    saving: boolean;
    canSave: boolean;
    error: string | null;
    /** The cursor starts in the first box that takes text. */
    focusFirst?: boolean;
    /** What deleting asks first. None: no bin. */
    deletes?: { title: string; message?: string };
    /** The delete is under way. */
    deleting?: boolean;
    /** Whether a value differs. Left out: any input or button tap counts. */
    changed?: boolean;
  }>(),
  // A `changed` left out stays apart from false.
  { deletes: undefined, changed: undefined },
);

const emit = defineEmits<{ save: []; close: []; delete: [] }>();

// A field was typed in or a button tapped.
const touched = ref(false);
// Whether "Discard your changes?" is open.
const asking = ref(false);

const fields = useTemplateRef("fields");
onMounted(() => {
  if (!props.focusFirst) return;

  fields.value?.querySelector<HTMLElement>(TEXT_FIELDS)?.focus();
});

// A radio or a tick box: picking one isn't typing.
const isChoice = (input: HTMLInputElement): boolean => {
  return input.type === "radio" || input.type === "checkbox";
};

function onInput() {
  touched.value = true;
}

// Days, pills and a list's bins are buttons, which send no input.
function onClick(e: MouseEvent) {
  if ((e.target as Element).closest("button")) touched.value = true;
}

function save() {
  if (!props.saving && !props.deleting && props.canSave) emit("save");
}

// Enter in a single-line box saves.
function onEnter(e: KeyboardEvent) {
  if (!(e.target instanceof HTMLInputElement) || isChoice(e.target)) return;
  if (e.isComposing) return;

  e.preventDefault();
  save();
}

function leave() {
  if (props.changed ?? touched.value) asking.value = true;
  else emit("close");
}
</script>

<template>
  <Modal :model-value="true" :title="title" sheet @update:model-value="leave">
    <div class="form-dialog">
      <div
        ref="fields"
        class="fields"
        @input="onInput"
        @click="onClick"
        @keydown.enter="onEnter"
      >
        <slot />
      </div>
      <div class="foot">
        <Alert v-if="error !== null">{{ error }}</Alert>
        <p v-if="deleting" class="deleting" role="status">Deleting...</p>
        <div class="actions">
          <div class="others">
            <Confirm
              v-if="deletes"
              :title="deletes.title"
              :message="deletes.message"
              confirm-label="Delete"
              variant="danger"
            >
              <IconButton
                variant="danger"
                aria-label="Delete"
                @click="emit('delete')"
              >
                <Icon :icon="Trash2" :size="20" />
              </IconButton>
            </Confirm>
            <slot name="action" />
          </div>
          <Button @click="leave">Cancel</Button>
          <Button
            variant="accent"
            :disabled="saving || deleting || !canSave"
            @click="save"
          >
            {{ saving ? "Saving..." : "Save" }}
          </Button>
        </div>
      </div>
    </div>
  </Modal>
  <AskDialog
    v-model="asking"
    title="Discard your changes?"
    cancel-label="Keep editing"
    confirm-label="Discard"
    variant="danger"
    @confirm="emit('close')"
  />
</template>

<style scoped lang="scss">
@use "../styles/mixins" as m;
@use "../styles/responsive" as r;

.form-dialog {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  color: var(--color-text);
}
// A grid, so a box keeps its height however little room there is.
.fields {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1fr);
  grid-auto-rows: max-content;
  align-content: start;
  gap: 0.75rem;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0.25rem 0.75rem 0.75rem;

  // The form owns its boxes, at any width.
  :deep(.text-input) {
    @include m.box;
  }
}
.deleting {
  @include m.note;
  margin: 0;
}
// Under the fields, on the surface of the app's tabs.
.foot {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  // The Android app sets the variable to 0 while the keyboard is up.
  padding-bottom: calc(
    0.5rem + var(--safe-area-inset-bottom, env(safe-area-inset-bottom))
  );
  background: var(--color-surface-raised);
  border-top: 1px solid var(--color-border-soft);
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
