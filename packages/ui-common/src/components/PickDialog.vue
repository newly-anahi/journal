<script setup lang="ts">
import Button from "./Button.vue";
import ListRow from "./ListRow.vue";
import Modal from "./Modal.vue";
import Section from "./Section.vue";

// A titled list to pick one row from. Mounted only while open.
defineProps<{
  title: string;
  options: { id: string; label: string; note?: string }[];
}>();

const emit = defineEmits<{ pick: [id: string]; close: [] }>();
</script>

<template>
  <Modal :model-value="true" :label="title" @update:model-value="emit('close')">
    <div class="pick-dialog">
      <p class="heading">{{ title }}</p>
      <Section>
        <ListRow
          v-for="option in options"
          :key="option.id"
          opens
          @open="emit('pick', option.id)"
        >
          {{ option.label }}
          <template v-if="option.note !== undefined" #note>
            {{ option.note }}
          </template>
        </ListRow>
      </Section>
      <div class="actions">
        <Button @click="emit('close')">Cancel</Button>
      </div>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "../styles/responsive" as r;

.pick-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  color: var(--color-text);
}
.heading {
  margin: 0;
  font-weight: 600;
}
.actions {
  display: flex;
  justify-content: flex-end;

  .button {
    min-height: r.$touch-target;
  }
}
</style>
