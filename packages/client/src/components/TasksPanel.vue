<script setup lang="ts">
import HabitList from "./HabitList.vue";
import TaskList from "./TaskList.vue";

defineProps<{ entryDate: string }>();
</script>

<template>
  <section class="tasks-panel">
    <HabitList :date="entryDate" />
    <TaskList :date="entryDate" />
  </section>
</template>

<style scoped lang="scss">
.tasks-panel {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  height: 100%;
  overflow-y: auto;
  padding: 1.5rem;
  box-sizing: border-box;
}
</style>
