<script setup lang="ts">
import { computed } from "vue";

import type { Habit } from "../api";
import { habitTicks } from "../composables/useHabits";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhoneTick from "./PhoneTick.vue";

// One habit on a day. A tick shows before the server answers.
const props = defineProps<{
  habit: Habit;
  date: string;
  done: boolean;
  note?: string;
}>();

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
    <div class="line">
      <PhoneTick
        :checked="checked"
        :label="habit.text"
        :disabled="pending !== undefined"
        round
        @change="tick"
      />
      <span class="text" :class="{ done: checked }">
        {{ habit.text }}
        <span v-if="habit.minimum !== null" class="minimum">
          {{ habit.minimum }}
        </span>
      </span>
      <small v-if="note !== undefined" class="note">{{ note }}</small>
    </div>
    <PhoneNotSaved v-if="failed" @retry="habitTicks.flush(key)" />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.line {
  @include p.row;
}
.text {
  flex: 1;
  min-width: 0;
  padding-block: 0.5rem;
  overflow-wrap: anywhere;

  &.done {
    color: var(--color-text-muted);
    text-decoration: line-through;
  }
}
.minimum {
  @include p.note;
  display: block;
}
.note {
  @include p.note;
  text-align: right;
}
</style>
