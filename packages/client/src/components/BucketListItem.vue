<script setup lang="ts">
import { Confirm, Icon, IconButton } from "@journal/ui-common";
import { Check, Trash2, Undo2 } from "lucide-vue-next";

import type { BucketListItem as Item } from "../api";

// One row, not-done or done today (undo). Emits intent, owns no data.
// previousCount, when above zero, notes the completions on other days.
defineProps<{
  item: Item;
  done: boolean;
  previousCount?: number;
}>();

const emit = defineEmits<{
  toggle: [];
  remove: [];
}>();
</script>

<template>
  <div class="item">
    <div class="item-main">
      <IconButton
        :title="done ? 'Undo -- not done today' : 'Done today'"
        @click="emit('toggle')"
      >
        <Icon :icon="done ? Undo2 : Check" :size="15" />
      </IconButton>
      <span class="item-text" :class="{ 'done-text': done }">
        {{ item.text }}
        <small v-if="previousCount !== undefined && previousCount > 0">
          Done {{ previousCount }} {{ previousCount === 1 ? "time" : "times" }}
          before
        </small>
      </span>
      <Confirm
        title="Delete this item?"
        confirm-label="Delete"
        variant="danger"
      >
        <IconButton variant="danger" title="Delete" @click="emit('remove')">
          <Icon :icon="Trash2" :size="15" />
        </IconButton>
      </Confirm>
    </div>
  </div>
</template>

<style scoped lang="scss">
.item {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.item-main {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.item-text {
  flex: 1;
  min-width: 0;

  &.done-text {
    color: var(--color-text-muted);
  }

  small {
    display: block;
    font-size: 0.75rem;
    color: var(--color-text-muted);
  }
}
</style>
