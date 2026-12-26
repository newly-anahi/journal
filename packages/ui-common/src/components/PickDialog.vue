<script setup lang="ts">
import AddRow from "./AddRow.vue";
import Button from "./Button.vue";
import ListRow from "./ListRow.vue";
import Modal from "./Modal.vue";
import Section from "./Section.vue";

// A titled list to pick one row from. Mounted only while open.
defineProps<{
  title: string;
  options: { id: string; label: string; note?: string }[];
  /** Given, a row that asks to add comes first. */
  addLabel?: string;
}>();

const emit = defineEmits<{ pick: [id: string]; add: []; close: [] }>();
</script>

<template>
  <Modal :model-value="true" :title="title" @update:model-value="emit('close')">
    <div class="pick-dialog">
      <Section>
        <AddRow
          v-if="addLabel !== undefined"
          :label="addLabel"
          @add="emit('add')"
        />
        <ListRow
          v-for="option in options"
          :key="option.id"
          opens
          @open="emit('pick', option.id)"
        >
          {{ option.label }}
          <template v-if="option.note !== undefined" #below>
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
.actions {
  display: flex;
  justify-content: flex-end;

  .button {
    min-height: r.$touch-target;
  }
}
</style>
