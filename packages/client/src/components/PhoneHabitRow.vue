<script setup lang="ts">
import { ListRow } from "@journal/ui-common";
import { computed } from "vue";

import type { Habit } from "../api";
import { habitTicks } from "../composables/useHabits";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhoneTick from "./PhoneTick.vue";

// One habit on a day, its text opening it. A tick shows before the server answers.
const props = defineProps<{
  habit: Habit;
  date: string;
  done: boolean;
  note?: string;
  /** How often it's meant, under the name. */
  schedule?: string;
  /** A stopped habit has no tick. */
  stopped?: boolean;
}>();

defineEmits<{ open: [] }>();

const key = computed(() => `${props.habit.id}/${props.date}`);
// A tick that failed shows as not made, until a retry works.
const failed = computed(() => habitTicks.errorOf(key.value) !== null);
// The tick on its way.
const pending = computed(() =>
  failed.value ? undefined : habitTicks.get(key.value),
);
const checked = computed(() => pending.value ?? props.done);

function tick(next: boolean) {
  habitTicks.schedule(key.value, next);
  return habitTicks.flush(key.value);
}
</script>

<template>
  <div class="phone-habit-row">
    <ListRow opens :done="checked && !stopped" @open="$emit('open')">
      <template v-if="!stopped" #start>
        <PhoneTick
          :checked="checked"
          :label="habit.text"
          :disabled="pending !== undefined"
          round
          @change="tick"
        />
      </template>
      {{ habit.text }}
      <template v-if="schedule !== undefined || habit.minimum !== null" #below>
        <span v-if="schedule !== undefined">{{ schedule }}</span>
        <span v-if="habit.minimum !== null">{{ habit.minimum }}</span>
      </template>
      <template v-if="note !== undefined" #note>{{ note }}</template>
    </ListRow>
    <PhoneNotSaved v-if="failed" @retry="habitTicks.flush(key)" />
  </div>
</template>
