<script setup lang="ts">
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
    <div class="line">
      <PhoneTick
        v-if="!stopped"
        :checked="checked"
        :label="habit.text"
        :disabled="pending !== undefined"
        round
        @change="tick"
      />
      <button
        type="button"
        class="text"
        :class="{ done: checked && !stopped }"
        @click="$emit('open')"
      >
        <span class="body">
          {{ habit.text }}
          <span v-if="schedule !== undefined" class="below">
            {{ schedule }}
          </span>
          <span v-if="habit.minimum !== null" class="below">
            {{ habit.minimum }}
          </span>
        </span>
        <small v-if="note !== undefined" class="note">{{ note }}</small>
        <span class="chevron" aria-hidden="true">&#8250;</span>
      </button>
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
  @include p.bare;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: 1;
  min-width: 0;
  min-height: 48px;
  padding-block: 0.5rem;
  overflow-wrap: anywhere;

  &.done {
    color: var(--color-text-muted);
  }
}
.body {
  flex: 1;
  min-width: 0;
}
.done .body {
  text-decoration: line-through;
}
.below {
  @include p.note;
  display: block;
}
.note {
  @include p.note;
  text-align: right;
}
.chevron {
  @include p.chevron;
}
</style>
