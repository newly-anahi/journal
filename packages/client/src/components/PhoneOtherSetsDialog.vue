<script setup lang="ts">
import { Button, Modal } from "@journal/ui-common";

import type { DayQuestionSet } from "../dayQuestions";

// The sets a day doesn't show, by name. Mounted only while open.
defineProps<{ sets: DayQuestionSet[] }>();

const emit = defineEmits<{ pick: [set: DayQuestionSet]; close: [] }>();
</script>

<template>
  <Modal :model-value="true" @update:model-value="emit('close')">
    <div class="phone-other-sets-dialog">
      <p class="heading">Another set</p>
      <div class="sets">
        <button
          v-for="set in sets"
          :key="set.id"
          type="button"
          class="set"
          @click="emit('pick', set)"
        >
          <span class="name">{{ set.name }}</span>
          <span class="chevron" aria-hidden="true">&#8250;</span>
        </button>
      </div>
      <Button @click="emit('close')">Cancel</Button>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

// The modal is teleported out of the phone layout, so sizes are set here.
.phone-other-sets-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  color: var(--color-text);

  .button {
    justify-content: center;
    min-height: r.$touch-target;
  }
}
.heading {
  margin: 0;
  font-weight: 600;
}
.sets > :not(:last-child) {
  border-bottom: 1px solid var(--color-border-soft);
}
.set {
  @include p.bare;
  @include p.row;
}
.name {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.chevron {
  @include p.chevron;
}
</style>
