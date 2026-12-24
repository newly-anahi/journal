<script setup lang="ts">
import HabitList from "../components/HabitList.vue";
import TaskList from "../components/TaskList.vue";
import { useDateParam } from "../composables/useDateParam";

// Needs no entry: a habit or a task links to a day by date only.
const date = useDateParam();
</script>

<template>
  <div class="phone-todos">
    <HabitList :date="date" />
    <TaskList :date="date" />
  </div>
</template>

<style scoped lang="scss">
.phone-todos {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem;
  font-family: var(--font-sans);
}
</style>
