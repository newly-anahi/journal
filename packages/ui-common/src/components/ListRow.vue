<script setup lang="ts">
// One row: a start, a title with lines below, a note, an end.
// With `opens`, the text and note are a button with a chevron.
const props = defineProps<{
  opens?: boolean;
  /** Strikes the title through, never the lines below. */
  done?: boolean;
  /** The button's accessible name, else its text. */
  label?: string;
}>();

const emit = defineEmits<{ open: [] }>();

function onClick() {
  if (props.opens) emit("open");
}
</script>

<template>
  <div class="list-row">
    <slot name="start" />
    <component
      :is="opens ? 'button' : 'div'"
      class="main"
      :type="opens ? 'button' : undefined"
      :aria-label="opens ? label : undefined"
      @click="onClick"
    >
      <span class="text">
        <span class="title" :class="{ done }"><slot /></span>
        <span v-if="$slots.below" class="below"><slot name="below" /></span>
      </span>
      <span v-if="$slots.note" class="note"><slot name="note" /></span>
      <span v-if="opens" class="chevron" aria-hidden="true">&#8250;</span>
    </component>
    <slot name="end" />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/mixins" as m;

.list-row {
  @include m.row;
}
.main {
  @include m.bare;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: 1;
  min-width: 0;
  min-height: 48px;
  padding-block: 0.5rem;
  overflow-wrap: anywhere;
  cursor: inherit;
}
button.main {
  cursor: pointer;
}
.text {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}
.title.done {
  color: var(--color-text-muted);
  text-decoration: line-through;
}
.below {
  @include m.note;
  display: flex;
  flex-direction: column;
}
.note {
  @include m.note;
  flex-shrink: 0;
  text-align: right;
}
.chevron {
  flex-shrink: 0;
  color: var(--color-accent-strong);
  font-size: 1.25rem;
}
</style>
