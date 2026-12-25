<script setup lang="ts">
import PhoneBucketList from "../components/PhoneBucketList.vue";
import TaskList from "../components/TaskList.vue";
import { useToday } from "../composables/useToday";

const today = useToday();
</script>

<template>
  <div class="phone-todos">
    <div class="tasks">
      <TaskList :date="today" />
    </div>
    <PhoneBucketList :date="today" />
  </div>
</template>

<style scoped lang="scss">
.phone-todos {
  font-family: var(--font-sans);
}
.tasks {
  padding: 1rem 1rem 0;
}
</style>
