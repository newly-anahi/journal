<script setup lang="ts">
import { Button, Confirm, Modal, TextInput } from "@journal/ui-common";
import { computed, onBeforeUnmount, ref, watch } from "vue";

import type { Prompt } from "../api";
import { useAction } from "../composables/useAction";
import {
  questionTextDrafts,
  usePromptBank,
} from "../composables/usePromptBank";
import PhoneNotSaved from "./PhoneNotSaved.vue";

// One question's wording and delete, or without a question a new one of the set.
// Mounted only while open. A rewording saves on closing too; a new one doesn't.
const props = defineProps<{ setId: string; question?: Prompt }>();

const emit = defineEmits<{ close: [] }>();

const { bank, newTextOf, addQuestion, removeQuestion } = usePromptBank();
const { error: removeError, attemptOnce } = useAction();

const box = newTextOf(props.setId);

// ============= Rewording =============

// The wording as last committed, saved or not.
function committedText() {
  const question = props.question!;
  return questionTextDrafts.get(question.id) ?? question.text;
}

const draft = ref(props.question ? committedText() : "");

// A load can change the wording. An edited box is left alone.
watch(
  () => props.question?.text,
  (text, previous) => {
    if (draft.value === previous) draft.value = text ?? "";
  },
);

const exists = computed(() =>
  bank.value.some((set) =>
    set.prompts.some((p) => p.id === props.question?.id),
  ),
);

// A blank box keeps the wording there was.
async function commitText() {
  // Deleted: its wording has nowhere to go.
  if (!props.question || !exists.value) return;

  const id = props.question.id;
  const text = draft.value.trim();
  if (text !== "" && text !== committedText()) {
    questionTextDrafts.schedule(id, text);
  }
  await questionTextDrafts.flush(id);
}

// Android can end a hidden app without closing the dialog.
function commitWhenHidden() {
  if (document.visibilityState === "hidden") commitText();
}

document.addEventListener("visibilitychange", commitWhenHidden);
onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", commitWhenHidden);
  commitText();
});

// ============= Actions =============

const text = computed({
  get: () => (props.question ? draft.value : box.text),
  set: (next: string) => {
    if (props.question) draft.value = next;
    else box.text = next;
  },
});
const failed = computed(() => {
  if (!props.question) return box.failed;

  return questionTextDrafts.errorOf(props.question.id) !== null;
});

// A new question leaves the dialog open, for the next one.
async function save() {
  if (!props.question) {
    await addQuestion(props.setId);
    return;
  }

  await commitText();
  if (!failed.value) emit("close");
}

async function remove() {
  const id = props.question!.id;
  const removed = await attemptOnce(id, () => removeQuestion(id));
  if (removed) emit("close");
}
</script>

<template>
  <Modal :model-value="true" @update:model-value="emit('close')">
    <div class="phone-question-dialog">
      <TextInput v-model="text" aria-label="Question" @keyup.enter="save" />
      <PhoneNotSaved v-if="failed" @retry="save" />
      <Button
        variant="accent"
        :disabled="!question && box.saving"
        @click="save"
      >
        {{ question ? "Save" : "Add" }}
      </Button>
      <template v-if="question">
        <PhoneNotSaved v-if="removeError !== null" @retry="remove" />
        <Confirm
          title="Delete this question?"
          message="Days you already answered keep it"
          confirm-label="Delete"
          variant="danger"
        >
          <Button variant="danger" @click="remove">Delete</Button>
        </Confirm>
      </template>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// The modal is teleported out of the phone layout, so sizes are set here.
.phone-question-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  color: var(--color-text);

  .button {
    justify-content: center;
    min-height: r.$touch-target;
  }

  .text-input {
    min-width: 0;
    min-height: r.$touch-target;
    font-size: 16px;
  }
}
</style>
