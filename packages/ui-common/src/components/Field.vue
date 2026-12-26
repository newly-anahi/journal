<script setup lang="ts">
// A label over its control.
defineProps<{
  label: string;
  /** The slot holds several controls. */
  group?: boolean;
}>();
</script>

<template>
  <component :is="group ? 'fieldset' : 'label'" class="field">
    <component :is="group ? 'legend' : 'span'" class="label">
      {{ label }}
    </component>
    <span class="content">
      <slot />
    </span>
  </component>
</template>

<style scoped lang="scss">
.field {
  display: block;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: none;
}
.label {
  display: block;
  padding: 0 0 0.5rem;
  font-size: 0.875rem;
  color: var(--color-text);
}
.content {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
</style>
