<script setup lang="ts">
import { BOX_LINE_PX } from "../calendarGesture";

// A calendar box's title and times, in whole lines. The title's first line
// always shows, the times only when they fit whole after the title.
defineProps<{
  title: string;
  /** "" for none. */
  times: string;
  /** How many lines the box holds. */
  lines: number;
}>();
</script>

<template>
  <span
    class="calendar-box-text"
    :style="{
      height: `${lines * BOX_LINE_PX}px`,
      lineHeight: `${BOX_LINE_PX}px`,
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
