<script setup lang="ts">
import { Button, Icon, IconButton } from "@journal/ui-common";
import { X } from "lucide-vue-next";
import { computed, useId, useTemplateRef } from "vue";

import { clockTimeAt, formatHeaderDay, formatTimeRange } from "../dates";
import type { TimeBox } from "../timeBox";

// Over the tabs while a box is on the columns: its day and times, what to do.
const props = defineProps<{ box: TimeBox; today: string }>();

const emit = defineEmits<{ cancel: []; create: [] }>();

const whenId = useId();
const day = computed(() => formatHeaderDay(props.box.date, props.today));
const times = computed(() => {
  const { start, end } = props.box;
  return formatTimeRange(clockTimeAt(start), clockTimeAt(end));
});

const create = useTemplateRef("create");

defineExpose({
  focusCreate: () => (create.value?.$el as HTMLElement | undefined)?.focus(),
});
</script>

<template>
  <div class="calendar-time-box-bar">
    <IconButton aria-label="Cancel" @click="emit('cancel')">
      <Icon :icon="X" :size="20" />
    </IconButton>
    <div :id="whenId" class="when" role="status">
      <p class="day">{{ day }}</p>
      <p class="times">{{ times }}</p>
    </div>
    <Button
      ref="create"
      variant="accent"
      class="create"
      :aria-describedby="whenId"
      @click="emit('create')"
    >
      Create
    </Button>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

// Exactly over the tabs, on their surface.
.calendar-time-box-bar {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0 0.75rem env(safe-area-inset-bottom) 0.25rem;
  background: var(--color-surface-raised);
  border-top: 1px solid var(--color-border-soft);
}
.when {
  flex: 1;
  min-width: 0;
  line-height: 1.25;
}
.day,
.times {
  margin: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.day {
  @include p.note;
}
// Digits of one width, so it holds still as the box is dragged.
.times {
  color: var(--color-text);
  font-size: 1rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.create {
  flex: none;
  justify-content: center;
  min-width: 6rem;
}
</style>
