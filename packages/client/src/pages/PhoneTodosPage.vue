<script setup lang="ts">
import { Chip } from "@journal/ui-common";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import PhoneBucketList from "../components/PhoneBucketList.vue";
import PhoneTodoGroups from "../components/PhoneTodoGroups.vue";

const route = useRoute();
const router = useRouter();

// The list shown lives in the URL (`?list=bucket`).
const isBucket = computed(() => route.query.list === "bucket");

// Replaces: Back leaves the tab, not the switch.
function show(list: "bucket" | undefined) {
  router.replace({ name: "phone-todos", query: { list } });
}
</script>

<template>
  <div class="phone-todos">
    <div class="switch" role="group" aria-label="List">
      <Chip
        :active="!isBucket"
        :aria-pressed="!isBucket"
        @click="show(undefined)"
      >
        Todos
      </Chip>
      <Chip :active="isBucket" :aria-pressed="isBucket" @click="show('bucket')">
        Bucket list
      </Chip>
    </div>
    <PhoneBucketList v-if="isBucket" />
    <PhoneTodoGroups v-else />
  </div>
</template>

<style scoped lang="scss">
.phone-todos {
  padding: 0.5rem 0.75rem 1.5rem;
  line-height: 1.4;
}
.switch {
  display: flex;
  justify-content: center;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}
</style>
