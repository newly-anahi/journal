<script setup lang="ts">
import { Alert, Button, ListRow } from "@journal/ui-common";
import { onMounted } from "vue";

import {
  rewriteNameAlone,
  useNotifications,
} from "../composables/useNotifications";
import { notificationSettingsAvailable } from "../shell";

// What keeps notifications from ringing, nothing when nothing does. No element
// of its own: the slot sits above the scheduling error.
const { blocked, inexact, error, allowExactAlarms, openSettings } =
  useNotifications();

// Android's permissions may have changed.
onMounted(rewriteNameAlone);
</script>

<template>
  <div v-if="blocked" class="blocked">
    <Alert>Android doesn't allow Journal's notifications</Alert>
    <Button v-if="notificationSettingsAvailable" @click="openSettings">
      Open Android's settings
    </Button>
  </div>
  <ListRow v-if="inexact">
    Notifications can arrive late
    <template #end>
      <Button @click="allowExactAlarms">Allow exact time</Button>
    </template>
  </ListRow>
  <slot />
  <Alert v-if="error !== null">{{ error }}</Alert>
</template>

<style scoped lang="scss">
.blocked {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  padding-block: 0.75rem;
}
</style>
