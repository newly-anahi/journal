<script setup lang="ts">
import {
  AddRow,
  Alert,
  Button,
  ListRow,
  Section,
  Switch,
} from "@journal/ui-common";
import { computed, onMounted, ref } from "vue";

import { useHabits } from "../composables/useHabits";
import { useLoad } from "../composables/useLoad";
import {
  rewriteNameAlone,
  useNotifications,
} from "../composables/useNotifications";
import { formatWeekdays } from "../dates";
import {
  type JournalNotification,
  notifiedHabits,
  sortByTime,
} from "../notifications";
import { notificationSettingsAvailable } from "../shell";
import NotificationDialog from "./NotificationDialog.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";

const {
  notifications,
  blocked,
  inexact,
  error,
  saveNotification,
  allowExactAlarms,
  openSettings,
} = useNotifications();

const { habits, loaded, loadHabits } = useHabits();
const { error: loadError, load } = useLoad();
if (!loaded.value) load(loadHabits);

onMounted(rewriteNameAlone);

const sorted = computed(() => sortByTime(notifications.value));

// "08:00, 30 min, every day".
function scheduleOf(notification: JournalNotification): string {
  const { time, minutes, days } = notification;
  const length = minutes === null ? [] : [`${minutes} min`];
  const on = days.length === 7 ? "every day" : formatWeekdays(days);

  return [time, ...length, on].join(", ");
}

// What it holds, "" when nothing.
function contentsOf(notification: JournalNotification): string {
  const { todos, habitIds } = notification;
  const names = notifiedHabits(notification, habits.value).map((h) => h.text);
  // Their names aren't here yet.
  const unnamed = !loaded.value && habitIds.length > 0 ? ["Habits"] : [];
  const parts = [...(todos ? ["Today's todos"] : []), ...names, ...unnamed];

  return parts.join(", ");
}

// The open dialog: without a notification it adds one.
const dialog = ref<{ notification?: JournalNotification } | null>(null);

function setOn(notification: JournalNotification, on: boolean) {
  saveNotification({ ...notification, on });
}
</script>

<template>
  <div class="notification-list">
    <Section title="Notifications" class="section-notifications">
      <div v-if="blocked" class="blocked">
        <Alert>Android doesn't allow Journal's notifications</Alert>
        <Button v-if="notificationSettingsAvailable" @click="openSettings">
          Open Android's settings
        </Button>
      </div>
      <ListRow
        v-for="notification in sorted"
        :key="notification.id"
        opens
        @open="dialog = { notification }"
      >
        {{ notification.name }}
        <template #below>
          <span>{{ scheduleOf(notification) }}</span>
          <span v-if="contentsOf(notification) !== ''">
            {{ contentsOf(notification) }}
          </span>
        </template>
        <template #end>
          <Switch
            :checked="notification.on"
            :label="`On: ${notification.name} ${notification.time}`"
            @change="setOn(notification, $event)"
          />
        </template>
      </ListRow>
      <AddRow label="Add a notification" @add="dialog = {}" />
    </Section>
    <Alert v-if="error !== null">{{ error }}</Alert>
    <PhoneLoadFailure
      v-if="!loaded && loadError !== null"
      :message="`Habits didn't load: ${loadError}`"
      :retry="() => load(loadHabits)"
    />
    <template v-if="inexact">
      <p class="note">Notifications can arrive late</p>
      <Button @click="allowExactAlarms">Allow exact time</Button>
    </template>

    <NotificationDialog
      v-if="dialog"
      :notification="dialog.notification"
      @close="dialog = null"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.notification-list {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;

  .section-notifications {
    align-self: stretch;
  }
}
.blocked {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  padding-block: 0.75rem;
}
.note {
  @include p.note;
  margin: 0;
}
</style>
