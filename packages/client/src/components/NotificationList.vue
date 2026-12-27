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

import { useAction } from "../composables/useAction";
import { useHabits } from "../composables/useHabits";
import { useLoad } from "../composables/useLoad";
import {
  rewriteNameAlone,
  useNotifications,
} from "../composables/useNotifications";
import {
  type JournalNotification,
  notifiedHabits,
  scheduleOf,
  sortByTime,
} from "../notifications";
import { notificationSettingsAvailable } from "../shell";
import NotificationDialog from "./NotificationDialog.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";

const {
  notifications,
  loaded,
  loadNotifications,
  updateNotification,
  blocked,
  inexact,
  error,
  allowExactAlarms,
  openSettings,
} = useNotifications();

const { error: loadError, load } = useLoad();
if (!loaded.value) load(loadNotifications);

const { habits, loaded: habitsLoaded, loadHabits } = useHabits();
const { error: habitsError, load: loadHabitList } = useLoad();
if (!habitsLoaded.value) loadHabitList(loadHabits);

onMounted(rewriteNameAlone);

const sorted = computed(() => sortByTime(notifications.value));

// What it holds, "" when nothing.
function contentsOf(notification: JournalNotification): string {
  const { todos, habitIds } = notification;
  const names = notifiedHabits(notification, habits.value).map((h) => h.text);
  // Their names aren't here yet.
  const isUnnamed = !habitsLoaded.value && habitIds.length > 0;
  const unnamed = isUnnamed ? ["Habits"] : [];
  const parts = [...(todos ? ["Today's todos"] : []), ...names, ...unnamed];

  return parts.join(", ");
}

// The open dialog: without a notification it adds one.
const dialog = ref<{ notification?: JournalNotification } | null>(null);

// A save that fails leaves the list, and so the switch, as it was.
const { error: saveError, attempt } = useAction();

function setOn(notification: JournalNotification, notifies: boolean) {
  attempt(() => updateNotification(notification.id, { notifies }));
}
</script>

<template>
  <div class="notification-list">
    <Section title="Notifications">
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
            :checked="notification.notifies"
            :label="`On: ${notification.name} ${notification.time}`"
            @change="setOn(notification, $event)"
          />
        </template>
      </ListRow>
      <Alert v-if="saveError !== null">{{ saveError }}</Alert>
      <Alert v-if="error !== null">{{ error }}</Alert>
      <PhoneLoadFailure
        v-if="!loaded && loadError !== null"
        :message="`Notifications didn't load: ${loadError}`"
        :retry="() => load(loadNotifications)"
      />
      <PhoneLoadFailure
        v-if="!habitsLoaded && habitsError !== null"
        :message="`Habits didn't load: ${habitsError}`"
        :retry="() => loadHabitList(loadHabits)"
      />
      <AddRow v-if="loaded" label="Add a notification" @add="dialog = {}" />
    </Section>
    <NotificationDialog
      v-if="dialog"
      :notification="dialog.notification"
      @close="dialog = null"
    />
  </div>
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
