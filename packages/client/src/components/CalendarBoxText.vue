<script setup lang="ts">
// A calendar box's title and times, in whole lines: with none, hidden from
// sight alone. The times show only when they fit whole after the title.
defineProps<{
  title: string;
  /** "" for none. */
  times: string;
  /** How many lines the box holds. */
  lines: number;
  lineHeight: number;
}>();
</script>

<template>
  <span
    class="calendar-box-text"
    :style="{
      height: `${lines * lineHeight}px`,
      lineHeight: `${lineHeight}px`,
    }"
  >
    <span class="title" :style="{ '-webkit-line-clamp': lines }">
      {{ title }}
    </span>
    <span v-if="times !== ''" class="times">{{ times }}</span>
  </span>
</template>

<style scoped lang="scss">
// What doesn't fit under the title wraps to a column that's cut off.
.calendar-box-text {
  display: flex;
  flex: none;
  flex-flow: column wrap;
  align-content: flex-start;
  overflow: hidden;
}
.title,
.times {
  flex: none;
  width: 100%;
}
.title {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
