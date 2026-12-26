<script setup lang="ts">
import { Chip } from "@journal/ui-common";
import { computed } from "vue";

import { setDayDrafts, shownSetDays } from "../composables/usePromptBank";
import { formatIsoWeekday, formatLongIsoWeekday } from "../dates";
import { ALL_DAYS } from "../notifications";
import PhoneNotSaved from "./PhoneNotSaved.vue";

// The weekdays a set shows on. A tap shows before the server answers.
const props = defineProps<{ set: { id: string; days: number[] } }>();

const picked = computed(() => shownSetDays(props.set));

function toggle(day: number) {
  const days = picked.value.includes(day)
    ? picked.value.filter((d) => d !== day)
    : [...picked.value, day].sort((a, b) => a - b);

  setDayDrafts.schedule(props.set.id, days);
  return setDayDrafts.flush(props.set.id);
}
</script>

<template>
  <div class="phone-set-days">
    <span class="label">Show on</span>
    <div class="days" role="group" aria-label="Show on">
      <Chip
        v-for="day in ALL_DAYS"
        :key="day"
        :active="picked.includes(day)"
        :aria-pressed="picked.includes(day)"
        :aria-label="formatLongIsoWeekday(day)"
        @click="toggle(day)"
      >
        {{ formatIsoWeekday(day) }}
      </Chip>
    </div>
    <span v-if="picked.length === 0" class="label">
      Shows only when you add it
    </span>
    <PhoneNotSaved
      v-if="setDayDrafts.errorOf(set.id) !== null"
      @retry="setDayDrafts.flush(set.id)"
    />
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

.phone-set-days {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.label {
  @include p.note;
}
.days {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 0.25rem;

  .chip {
    justify-content: center;
    min-height: r.$touch-target;
    padding: 0;
    font-size: 0.875rem;
  }
}
</style>
