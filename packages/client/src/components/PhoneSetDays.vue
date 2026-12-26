<script setup lang="ts">
import { Field, WeekdayPicker } from "@journal/ui-common";
import { computed } from "vue";

import { setDayDrafts, shownSetDays } from "../composables/usePromptBank";
import PhoneNotSaved from "./PhoneNotSaved.vue";

// The weekdays a set shows on. A tap shows before the server answers.
const props = defineProps<{ set: { id: string; days: number[] } }>();

const picked = computed(() => shownSetDays(props.set));

function choose(days: number[]) {
  setDayDrafts.schedule(props.set.id, days);
  return setDayDrafts.flush(props.set.id);
}
</script>

<template>
  <div class="phone-set-days">
    <Field label="Show on" group>
      <WeekdayPicker :model-value="picked" @update:model-value="choose" />
    </Field>
    <span v-if="picked.length === 0" class="label"> Only when you add it </span>
    <PhoneNotSaved
      v-if="setDayDrafts.errorOf(set.id) !== null"
      @retry="setDayDrafts.flush(set.id)"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-set-days {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-block: 0.75rem;
}
.label {
  @include p.note;
}
</style>
