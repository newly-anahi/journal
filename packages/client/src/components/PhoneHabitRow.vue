<script setup lang="ts">
import { ListRow } from "@journal/ui-common";
import { computed } from "vue";

import type { Habit } from "../api";
import { habitTicks } from "../composables/useHabits";
import { endHold, heldOn, toggleHold } from "../composables/useHeld";
import { shownTick } from "../drafts";
import HabitWeek from "./HabitWeek.vue";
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
  /** Shows the week `date` falls in. */
  week?: boolean;
  /** A stopped habit has no tick. */
  stopped?: boolean;
  /** A long press can hold it, unless done. */
  holdable?: boolean;
}>();

defineEmits<{ open: [] }>();

const key = computed(() => `${props.habit.id}/${props.date}`);
// A tick that failed shows as not made, until a retry works.
const failed = computed(() => habitTicks.errorOf(key.value) !== null);
// The tick hasn't reached the server.
const saving = computed(
  () => habitTicks.get(key.value) !== undefined && !failed.value,
);
const checked = computed(() => shownTick(habitTicks, key.value, props.done));

const canHold = computed(
  () => props.holdable && !checked.value && !props.stopped,
);
const held = computed(
  () => canHold.value && heldOn(props.date).includes(props.habit.id),
);

function tick(next: boolean) {
  if (next) endHold(props.habit.id, props.date);
  habitTicks.schedule(key.value, next);
  return habitTicks.flush(key.value);
}
</script>

<template>
  <div class="phone-habit-row">
    <ListRow
      opens
      :done="checked && !stopped"
      :holdable="canHold"
      :held="held"
      @open="$emit('open')"
      @hold="toggleHold(habit.id, date)"
    >
      <template v-if="!stopped" #start>
        <PhoneTick
          :checked="checked"
          :label="habit.text"
          :disabled="saving"
          round
          @change="tick"
        />
      </template>
      {{ habit.text }}
      <template
        v-if="schedule !== undefined || habit.minimum !== null || week"
        #below
      >
        <span v-if="schedule !== undefined">{{ schedule }}</span>
        <span v-if="habit.minimum !== null">{{ habit.minimum }}</span>
        <HabitWeek v-if="week" :habit="habit" :date="date" :marked="date" />
      </template>
      <template v-if="note !== undefined" #note>{{ note }}</template>
    </ListRow>
    <PhoneNotSaved v-if="failed" @retry="habitTicks.flush(key)" />
  </div>
</template>
