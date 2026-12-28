<script setup lang="ts">
import { computed } from "vue";

import { isItemDone, itemTitle, type Source } from "../dayColumn";
import PhoneTick from "./PhoneTick.vue";

// The box of an event, todo or habit of the journal's, its text opening it.
const props = defineProps<{
  item: Source;
  /** "" for all day. */
  times: string;
  tickable: boolean;
}>();

const emit = defineEmits<{ open: []; tick: [done: boolean] }>();

const title = computed(() => itemTitle(props.item));
const done = computed(() => isItemDone(props.item));
const kind = computed(() => {
  if (props.item.kind === "todo") return "todo";

  return props.item.kind === "journal" && props.item.habit ? "habit" : "event";
});
const label = computed(() => {
  const doneWord = done.value ? ", done" : "";

  return `${props.times} ${title.value}, ${kind.value}${doneWord}`.trim();
});
</script>

<template>
  <div class="calendar-own-item" :class="{ done }">
    <PhoneTick
      v-if="tickable"
      :checked="done"
      :label="`${title} done`"
      :round="kind === 'habit'"
      @change="emit('tick', $event)"
    />
    <button
      type="button"
      class="text"
      :aria-label="label"
      @click="emit('open')"
    >
      <span>{{ title }}</span>
      <span v-if="times !== ''">{{ times }}</span>
    </button>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.calendar-own-item {
  display: flex;
  box-sizing: border-box;
  overflow: hidden;
  border: 1px dashed var(--color-accent-ink);
  border-radius: var(--radius-sm);
  background: var(--color-accent);
  color: var(--color-accent-ink);

  &.done {
    opacity: 0.55;
    text-decoration: line-through;
  }
}
// As tall as the box, not the row's height.
.calendar-own-item .phone-tick {
  align-self: stretch;
  min-height: 0;
  margin: 0;

  // Rose on rose would not show.
  :deep(.box) {
    border-color: var(--color-accent-ink);

    &:checked {
      background: var(--color-accent-ink);

      &::after {
        color: var(--color-accent);
      }
    }
  }
}
.text {
  @include p.bare;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  padding: 0.125rem 0.25rem;
  overflow: hidden;
  color: inherit;
  font-size: 0.75rem;
  line-height: 1.25;
  text-decoration: inherit;
  overflow-wrap: anywhere;
}
</style>
