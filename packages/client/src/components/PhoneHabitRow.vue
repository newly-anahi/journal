<script setup lang="ts">
import { computed, ref } from "vue";

import type { Habit } from "../api";
import { useHabits } from "../composables/useHabits";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhoneTick from "./PhoneTick.vue";

// One habit on a day. A tick shows before the server answers.
const props = defineProps<{
  habit: Habit;
  date: string;
  done: boolean;
  note?: string;
}>();

const { markHabitDone, unmarkHabitDone } = useHabits();

// The tick on its way, and the one that failed.
const pending = ref<boolean | null>(null);
const failed = ref<boolean | null>(null);
const checked = computed(() => pending.value ?? props.done);

async function tick(next: boolean) {
  pending.value = next;
  failed.value = null;

  const write = next ? markHabitDone : unmarkHabitDone;
  try {
    await write(props.habit.id, props.date);
  } catch {
    failed.value = next;
  }
  pending.value = null;
}
</script>

<template>
  <div class="phone-habit-row">
    <div class="line">
      <PhoneTick
        :checked="checked"
        :label="habit.text"
        :disabled="pending !== null"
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
    <PhoneNotSaved v-if="failed !== null" @retry="tick(failed)" />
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
