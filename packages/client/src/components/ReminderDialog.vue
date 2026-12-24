<script setup lang="ts">
import { Alert, Button, Modal, TextInput } from "@journal/ui-common";

import { useReminder } from "../composables/useReminder";

const open = defineModel<boolean>({ required: true });
const { enabled, time, blocked, error } = useReminder();
</script>

<template>
  <Modal v-model="open">
    <div class="reminder">
      <label class="switch">
        <input v-model="enabled" type="checkbox" />
        Remind me every day
      </label>
      <TextInput v-model="time" type="time" aria-label="Reminder time" />
      <Alert v-if="blocked">
        Allow notifications for Journal in Android settings.
      </Alert>
      <Alert v-if="error !== null">{{ error }}</Alert>
      <Button class="close" @click="open = false">Close</Button>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

// The modal is teleported out of the phone layout, so sizes are set here.
.reminder {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  color: var(--color-text);
}
.switch {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: r.$touch-target;

  input {
    width: 1.25rem;
    height: 1.25rem;
    accent-color: var(--color-accent);
  }
}
.reminder .text-input {
  min-height: r.$touch-target;
  font-size: 16px;
}
.reminder .close {
  align-self: flex-end;
  min-height: r.$touch-target;
}
</style>
