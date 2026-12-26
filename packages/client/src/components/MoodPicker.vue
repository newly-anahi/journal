<script setup lang="ts">
import { Alert, Icon } from "@journal/ui-common";
import { computed, onMounted } from "vue";

import { useAction } from "../composables/useAction";
import { useMoods } from "../composables/useMoods";
import { MOODS, type MoodLevel } from "../mood";
import RetryButton from "./RetryButton.vue";

// One tap for how `date` felt. Loads and shows its own errors, apart from
// whatever it sits above.
const props = defineProps<{ date: string }>();

const { moods, loadError, loadMoods, setMood, clearMood } = useMoods();
const { error, attempt } = useAction();

const chosen = computed(() => moods.value.get(props.date));

onMounted(loadMoods);

// Tapping the chosen face again clears it.
function toggle(level: MoodLevel) {
  const date = props.date;
  const clearing = chosen.value === level;

  return attempt(() => (clearing ? clearMood(date) : setMood(date, level)));
}
</script>

<template>
  <div class="mood-picker">
    <div class="faces" role="group" aria-label="Mood">
      <button
        v-for="mood in MOODS"
        :key="mood.level"
        type="button"
        class="face"
        :class="`level-${mood.level}`"
        :aria-label="mood.label"
        :title="mood.label"
        :aria-pressed="chosen === mood.level"
        @click="toggle(mood.level)"
      >
        <Icon :icon="mood.icon" :size="20" />
      </button>
    </div>
    <Alert v-if="error !== null">{{ error }}</Alert>
    <div v-if="loadError !== null" class="load-error">
      <Alert>{{ loadError }}</Alert>
      <RetryButton @click="loadMoods" />
    </div>
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

.mood-picker {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  flex-shrink: 0;
  font-family: var(--font-sans);
}
.faces {
  display: flex;
  gap: 0.25rem;
}
.face {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-text-muted);
  cursor: pointer;

  @include r.phone {
    width: r.$touch-target;
    height: r.$touch-target;
  }

  &:hover {
    background: var(--color-surface-raised);
  }

  &[aria-pressed="true"] {
    border-color: var(--color-text);
    color: var(--color-text);
  }
}
@for $level from 1 through 5 {
  .level-#{$level}[aria-pressed="true"] {
    background: var(--color-mood-#{$level});
  }
}
.load-error {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
</style>
