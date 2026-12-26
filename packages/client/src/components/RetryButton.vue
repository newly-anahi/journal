<template>
  <button type="button" class="retry-button">Try again</button>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.retry-button {
  @include p.link;

  &:disabled {
    color: var(--color-text-muted);
    cursor: default;
  }
}
</style>
