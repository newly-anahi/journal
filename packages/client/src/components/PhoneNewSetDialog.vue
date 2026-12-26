<script setup lang="ts">
import { FormDialog, TextInput } from "@journal/ui-common";
import { ref } from "vue";

import { useAction } from "../composables/useAction";
import { usePromptBank } from "../composables/usePromptBank";

// A new set's name. Mounted only while open; closing adds nothing.
const emit = defineEmits<{ close: []; added: [id: string] }>();

const { createSet } = usePromptBank();
const { error, attemptOnce } = useAction();

// Made once, so a create sent again is the same set.
const newId = crypto.randomUUID();
const name = ref("");
const saving = ref(false);

// A dialog closed meanwhile emits nothing, so nobody is moved.
async function save() {
  let id: string | undefined;

  saving.value = true;
  await attemptOnce("new", async () => {
    id = await createSet(newId, name.value.trim());
  });
  saving.value = false;
  if (id !== undefined) emit("added", id);
}
</script>

<template>
  <FormDialog
    title="New set"
    :saving="saving"
    :can-save="name.trim() !== ''"
    :error="error"
    @save="save"
    @close="emit('close')"
  >
    <div class="phone-new-set-dialog">
      <TextInput v-model="name" placeholder="Name" aria-label="Set name" />
    </div>
  </FormDialog>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// The modal is teleported out of the phone layout, so sizes are set here.
.phone-new-set-dialog {
  display: flex;
  flex-direction: column;

  .text-input {
    min-width: 0;
    min-height: r.$touch-target;
    font-size: 16px;
  }
}
</style>
