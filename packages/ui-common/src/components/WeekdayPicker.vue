<script setup lang="ts">
// Seven day buttons, Sunday first. The model holds ISO weekdays, sorted.
const model = defineModel<number[]>({ required: true });

const dayName = (day: number, weekday: "long" | "narrow"): string => {
  const format = new Intl.DateTimeFormat(undefined, {
    weekday,
    timeZone: "UTC",
  });

  // June 2026 starts on a Monday, so the day of the month is the weekday.
  return format.format(Date.UTC(2026, 5, day));
};

const DAYS = [7, 1, 2, 3, 4, 5, 6].map((day) => ({
  day,
  letter: dayName(day, "narrow"),
  name: dayName(day, "long"),
}));

function toggle(day: number) {
  model.value = model.value.includes(day)
    ? model.value.filter((d) => d !== day)
    : [...model.value, day].sort((a, b) => a - b);
}
</script>

<template>
  <div class="weekday-picker" role="group">
    <button
      v-for="{ day, letter, name } in DAYS"
      :key="day"
      type="button"
      class="day"
      :aria-label="name"
      :aria-pressed="model.includes(day)"
      @click="toggle(day)"
    >
      <span class="circle">{{ letter }}</span>
    </button>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/responsive" as r;

.weekday-picker {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
}
// The whole column is tapped, the circle only drawn in it.
.day {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: r.$touch-target;
  padding: 0;
  border: none;
  background: none;
  font: inherit;
  font-size: 0.875rem;
  cursor: pointer;

  &[aria-pressed="true"] .circle {
    background: var(--color-accent);
    border-color: var(--color-accent);
    color: var(--color-accent-ink);
    font-weight: 600;
  }
}
.circle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: calc(100% - 0.25rem);
  max-width: r.$touch-target;
  aspect-ratio: 1;
  border: 1px solid var(--color-border-soft);
  border-radius: 50%;
  color: var(--color-text-muted);
}
</style>
