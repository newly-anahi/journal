<script setup lang="ts">
import { computed, provide, toRef } from "vue";
import {
  matchedRouteKey,
  routeLocationKey,
  type RouteLocationNormalizedLoaded,
} from "vue-router";

import { pageKey } from "../composables/usePage";

// One screen at its own address: `useRoute` in it reads that, not the app's.
// Until it has `arrived` it takes no tap, and its parts act on nothing.
const props = defineProps<{
  address: RouteLocationNormalizedLoaded;
  arrived: boolean;
  /** Read once, as the page is made. */
  name: string | null;
}>();

const emit = defineEmits<{ in: [] }>();

const ownAddress = new Proxy({} as RouteLocationNormalizedLoaded, {
  get: (_, field) => Reflect.get(props.address, field),
});
const record = computed(() => props.address.matched.at(-1));
const screen = computed(() => record.value?.components?.default);

provide(routeLocationKey, ownAddress);
// For the screen's route guards.
provide(matchedRouteKey, record);
provide(pageKey, {
  arrived: toRef(props, "arrived"),
  name: props.name,
  setIn: () => emit("in"),
});
</script>

<template>
  <div class="phone-page" :inert="!arrived">
    <component :is="screen" />
  </div>
</template>

<style scoped lang="scss">
.phone-page {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}
</style>
