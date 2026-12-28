<script setup lang="ts" generic="T extends string">
import { Choice, TextInput } from "@journal/ui-common";
import { computed } from "vue";

// How often: a unit, then "Every [n]". The slot adds what a unit needs.
defineProps<{ options: { value: T; label: string }[] }>();

/** "never" for no repeat, else the unit. */
const unit = defineModel<T>("unit", { required: true });
/** As typed. */
const every = defineModel<string>("every", { required: true });

const unitName = computed(() =>
  Number(every.value) === 1 ? unit.value : `${unit.value}s`,
);
</script>

<template>
  <Choice v-model="unit" :options="options" label="Repeat" />
  <template v-if="unit !== 'never'">
    <label class="every">
      Every
      <TextInput v-model="every" inputmode="numeric" />
      {{ unitName }}
    </label>
    <slot />
  </template>
</template>

<style scoped lang="scss">
.every {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;

  .text-input {
    width: 4rem;
  }
}
</style>
