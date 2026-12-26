<script setup lang="ts">
import { Alert, Button } from "@journal/ui-common";
import { computed, onMounted, ref } from "vue";

import { useHabits } from "../composables/useHabits";
import { useLoad } from "../composables/useLoad";
import {
  rewriteWords,
  useNotifications,
} from "../composables/useNotifications";
import { formatWeekdays } from "../dates";
import {
  habitTimes,
  type JournalNotification,
  notifiedHabits,
  sortByTime,
} from "../notifications";
import { notificationSettingsAvailable } from "../shell";
import { sortHabits } from "../sort";
import NotificationDialog from "./NotificationDialog.vue";
import PhoneAddRow from "./PhoneAddRow.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";
import PhoneSection from "./PhoneSection.vue";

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

onMounted(rewriteWords);

const sorted = computed(() => sortByTime(notifications.value));

const notNotified = computed(() => {
  if (!loaded.value) return [];

  const silent = habits.value.filter(
    (h) => h.active && habitTimes(notifications.value, h.id).length === 0,
  );
  return sortHabits(silent).map((h) => h.text);
});

function contentsOf(notification: JournalNotification): string {
  const { words, todos } = notification;
  const names = notifiedHabits(notification, habits.value).map((h) => h.text);
  const parts = [
    ...(words === "" ? [] : [words]),
    ...(todos ? ["Today's todos"] : []),
    ...names,
  ];
  if (parts.length > 0) return parts.join(", ");

  // Its habits' names aren't here yet.
  return loaded.value ? "Nothing in it" : "Habits";
}

// The open dialog: without a notification it adds one.
const dialog = ref<{ notification?: JournalNotification } | null>(null);

function setOn(notification: JournalNotification, event: Event) {
  const { checked } = event.target as HTMLInputElement;
  saveNotification({ ...notification, on: checked });
}
</script>

<template>
  <div class="notification-list">
    <PhoneSection title="Notifications">
      <div v-if="blocked" class="blocked">
        <Alert>Android doesn't allow Journal's notifications</Alert>
        <Button v-if="notificationSettingsAvailable" @click="openSettings">
          Open Android's settings
        </Button>
      </div>
      <PhoneAddRow label="Add a notification" @add="dialog = {}" />
      <div v-for="notification in sorted" :key="notification.id" class="row">
        <button type="button" class="edit" @click="dialog = { notification }">
          <span class="body">
            <span class="when">
              {{ notification.time }} ·
              {{ formatWeekdays(notification.days) }}
            </span>
            {{ contentsOf(notification) }}
          </span>
          <span class="chevron" aria-hidden="true">&#8250;</span>
        </button>
        <label class="switch">
          <input
            type="checkbox"
            :checked="notification.on"
            :aria-label="`On: ${notification.time}, ${contentsOf(notification)}`"
            @change="setOn(notification, $event)"
          />
        </label>
      </div>
    </PhoneSection>
    <Alert v-if="error !== null">{{ error }}</Alert>
    <PhoneLoadFailure
      v-if="!loaded && loadError !== null"
      :message="`Habits didn't load: ${loadError}`"
      :retry="() => load(loadHabits)"
    />
    <p v-if="notNotified.length > 0" class="note">
      Not notified: {{ notNotified.join(", ") }}
    </p>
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
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

.notification-list {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;

  .phone-section {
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
.row {
  @include p.row;
}
.edit {
  @include p.bare;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: 1;
  min-width: 0;
  min-height: 48px;
  padding-block: 0.5rem;
  overflow-wrap: anywhere;
}
.body {
  flex: 1;
  min-width: 0;
}
.when {
  @include p.note;
  display: block;
}
.chevron {
  @include p.chevron;
}
.switch {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: r.$touch-target;
  min-height: r.$touch-target;

  input {
    width: 1.25rem;
    height: 1.25rem;
    accent-color: var(--color-accent);
  }
}
.note {
  @include p.note;
  margin: 0;
}
</style>
