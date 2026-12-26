<script setup lang="ts">
import { useTemplateRef } from "vue";

// A text box as tall as its text. Attrs fall through to the textarea.
defineProps<{
  /** No edge, for inside a card. */
  plain?: boolean;
  /** For writing. */
  serif?: boolean;
}>();

const model = defineModel<string>({ required: true });

const box = useTemplateRef("box");

// Not v-model: it holds text back while a phone keyboard composes a word.
function onInput(event: Event) {
  model.value = (event.target as HTMLTextAreaElement).value;
}

defineExpose({
  focus: () => box.value?.focus(),
  blur: () => box.value?.blur(),
});
</script>

<template>
  <textarea
    ref="box"
    class="growing-text"
    :class="{ plain, serif }"
    rows="1"
    :value="model"
    @input="onInput"
  />
</template>

<style scoped lang="scss">
@use "../styles/mixins" as m;

// `field-sizing` needs `rows="1"`.
.growing-text {
  @include m.box;
  resize: none;
  field-sizing: content;

  &:focus {
    outline: none;
  }

  &:not(.plain):focus {
    border-color: var(--color-accent);
  }

  &.serif {
    font-family: var(--font-serif);
    font-size: 1.0625rem;
    line-height: 1.5;
  }

  &.plain {
    padding-inline: 0;
    border: none;
    border-radius: 0;
    background: none;
  }

  &:disabled {
    opacity: 0.6;
  }
}
</style>
