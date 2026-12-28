<script setup lang="ts">
import { Button } from "@journal/ui-common";
import { computed, useId, useTemplateRef } from "vue";

import { clockTimeAt, formatHeaderDay, formatTimeRange } from "../dates";
import type { TimeBox } from "../timeBox";

// Under the columns while a box is on them: its day and times, and what to do.
const props = defineProps<{ box: TimeBox; today: string }>();

const emit = defineEmits<{ cancel: []; create: [] }>();

const whenId = useId();
const when = computed(() => {
  const { date, start, end } = props.box;
  const day = formatHeaderDay(date, props.today);
  const times = formatTimeRange(clockTimeAt(start), clockTimeAt(end));

  return `${day}, ${times}`;
});

const create = useTemplateRef("create");

defineExpose({
  focusCreate: () => (create.value?.$el as HTMLElement | undefined)?.focus(),
});
</script>

<template>
  <div class="calendar-time-box-bar">
    <p :id="whenId" class="when" role="status">{{ when }}</p>
    <div class="actions">
      <Button @click="emit('cancel')">Cancel</Button>
      <Button
        ref="create"
        variant="accent"
        :aria-describedby="whenId"
        @click="emit('create')"
      >
        Create
      </Button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.calendar-time-box-bar {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0 0.75rem 0.5rem;
}
// One line, so the grid above keeps its height as the box is dragged.
.when {
  margin: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>
