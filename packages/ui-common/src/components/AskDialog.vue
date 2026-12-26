<script setup lang="ts">
import Button from "./Button.vue";
import Modal from "./Modal.vue";

// A question with two answers: to back out, or to go ahead.
withDefaults(
  defineProps<{
    title: string;
    message?: string;
    cancelLabel?: string;
    confirmLabel: string;
    variant?: "default" | "accent" | "danger";
    /** Going ahead is under way. */
    busy?: boolean;
  }>(),
  { message: "", cancelLabel: "Cancel", variant: "default" },
);

const open = defineModel<boolean>({ required: true });

defineEmits<{ confirm: [] }>();
</script>

<template>
  <Modal v-model="open" :title="title">
    <div class="ask-dialog">
      <p v-if="message" class="message">{{ message }}</p>
      <div class="answers">
        <Button @click="open = false">{{ cancelLabel }}</Button>
        <Button :variant="variant" :disabled="busy" @click="$emit('confirm')">
          {{ confirmLabel }}
        </Button>
      </div>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "../styles/responsive" as r;

.ask-dialog {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  padding-top: 0.5rem;
}
.message {
  margin: 0;
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
.answers {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;

  .button {
    min-height: r.$touch-target;
  }
}
</style>
