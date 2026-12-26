<script setup lang="ts">
import { Field, FormDialog, TextInput } from "@journal/ui-common";
import { ref } from "vue";

import { useAction } from "../composables/useAction";
import { usePromptBank } from "../composables/usePromptBank";
import { isGone } from "../errors";

// A set's name to edit, or none for a new set. Mounted only while open.
const props = defineProps<{ set?: { id: string; name: string } }>();

const emit = defineEmits<{ close: []; added: [id: string] }>();

const { createSet, renameSet } = usePromptBank();
const { error, attemptOnce } = useAction();

// Made once, so a create sent again is the same set.
const id = props.set?.id ?? crypto.randomUUID();
const name = ref(props.set?.name ?? "");
const saving = ref(false);

// A dialog closed meanwhile emits nothing, so nobody is moved.
async function create() {
  let added: string | undefined;
  await attemptOnce(id, async () => {
    added = await createSet(id, name.value.trim());
  });
  if (added !== undefined) emit("added", added);
}

async function rename(stored: string) {
  const next = name.value.trim();

  const saved = await attemptOnce(id, async () => {
    if (next === stored) return;

    try {
      await renameSet(id, next);
    } catch (e) {
      if (!isGone(e)) throw e;

      throw new Error("This set was deleted.", { cause: e });
    }
  });
  if (saved) emit("close");
}

async function save() {
  const set = props.set;

  saving.value = true;
  await (set ? rename(set.name) : create());
  saving.value = false;
}
</script>

<template>
  <FormDialog
    :title="set ? 'Edit set' : 'New set'"
    :saving="saving"
    :can-save="name.trim() !== ''"
    :error="error"
    :focus-first="!set"
    @save="save"
    @close="emit('close')"
  >
    <Field label="Name">
      <TextInput v-model="name" />
    </Field>
  </FormDialog>
</template>
