<script setup lang="ts">
import { Button, Modal, TextInput } from "@journal/ui-common";

import { NEW_SET, usePromptBank } from "../composables/usePromptBank";
import PhoneNotSaved from "./PhoneNotSaved.vue";

// A new set's name. Mounted only while open; closing adds nothing.
const emit = defineEmits<{ close: []; added: [id: string] }>();

const { newTextOf, addSet } = usePromptBank();
const box = newTextOf(NEW_SET);

// A dialog closed meanwhile emits nothing, so nobody is moved.
async function add() {
  const id = await addSet();
  if (id !== undefined) emit("added", id);
}
</script>

<template>
  <Modal :model-value="true" @update:model-value="emit('close')">
    <div class="phone-new-set-dialog">
      <TextInput v-model="box.text" aria-label="Set name" @keyup.enter="add" />
      <PhoneNotSaved v-if="box.failed" @retry="add" />
      <Button variant="accent" :disabled="box.saving" @click="add">
        {{ box.saving ? "Saving..." : "Add" }}
      </Button>
      <Button @click="emit('close')">Done</Button>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// The modal is teleported out of the phone layout, so sizes are set here.
.phone-new-set-dialog {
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
