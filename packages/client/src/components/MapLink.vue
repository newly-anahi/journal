<script setup lang="ts">
import { Icon } from "@journal/ui-common";
import { MapPin } from "lucide-vue-next";
import { computed } from "vue";

import { locationLabel, mapsUrl } from "../mapsUrl";

// The Android app hands an outside link to the phone, which opens its maps app.
// The place is sent to Google only on a tap.
const props = defineProps<{ location: string }>();

const label = computed(() => locationLabel(props.location));
// Not "Open Open link in maps" for a location that is only a link.
const name = computed(() =>
  label.value === "Open link" ? label.value : `Open ${label.value} in maps`,
);
</script>

<template>
  <a
    class="map-link"
    :href="mapsUrl(location)"
    target="_blank"
    rel="noopener noreferrer"
    :aria-label="name"
  >
    <Icon :icon="MapPin" :size="14" />
    <span class="label">{{ label }}</span>
  </a>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;

.map-link {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 0.25rem;
  max-width: 100%;
  color: var(--color-accent-strong);
  font-size: 0.875rem;
  text-decoration: none;

  @include r.phone {
    min-height: r.$touch-target;
  }

  svg {
    flex-shrink: 0;
  }
}
.label {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
