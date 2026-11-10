<template>
  <ul class="list-group">
    <slot />
  </ul>
</template>

<style scoped lang="scss">
.list-group {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  text-align: left;
}
</style>
