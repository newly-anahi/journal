<script setup lang="ts">
import { AddRow, Alert, ListRow, Section, Switch } from "@journal/ui-common";
import { computed, ref } from "vue";
import { useRouter } from "vue-router";

import { useAction } from "../composables/useAction";
import { useHabits } from "../composables/useHabits";
import { useLoad } from "../composables/useLoad";
import { useNotifications } from "../composables/useNotifications";
import { formatLength, formatWeekdays, formatTime } from "../dates";
import {
  type JournalNotification,
  notifiedHabits,
  sortByTime,
} from "../notifications";
import NotificationDialog from "./NotificationDialog.vue";
import NotificationProblems from "./NotificationProblems.vue";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";

const router = useRouter();
const { notifications, loaded, loadNotifications, updateNotification } =
  useNotifications();

const { error: loadError, load } = useLoad();
if (!loaded.value) load(loadNotifications);

// The habit list beside this one loads them, and says when it can't.
const { habits, loaded: habitsLoaded } = useHabits();

const sorted = computed(() => sortByTime(notifications.value));

// What it holds, "" when nothing.
function contentsOf(notification: JournalNotification): string {
  const { todos, habitIds } = notification;
  const names = notifiedHabits(notification, habits.value).map((h) => h.text);
  // Their names aren't here yet.
  const isUnnamed = !habitsLoaded.value && habitIds.length > 0;
  const unnamed = isUnnamed ? ["Habits"] : [];
  const parts = [...names, ...unnamed, ...(todos ? ["Today's todos"] : [])];

  return parts.join(", ");
}

function open(id: string) {
  return router.push({ name: "phone-notification", params: { id } });
}

// Whether the dialog for a new one is open.
const adding = ref(false);

function onAdded(id: string) {
  adding.value = false;
  open(id);
}

// A save that fails leaves the list, and so the switch, as it was.
const { error: saveError, attempt } = useAction();

function setNotifies(notification: JournalNotification, notifies: boolean) {
  attempt(() => updateNotification(notification.id, { notifies }));
}
</script>

<template>
  <div class="notification-list">
    <Section title="Notifications">
      <NotificationProblems>
        <ListRow
          v-for="notification in sorted"
          :key="notification.id"
          opens
          @open="open(notification.id)"
        >
          <span class="line">
            <span class="when">
              <span>{{ formatTime(notification.time) }}</span>
              <span v-if="notification.minutes !== null" class="more">
                {{ formatLength(notification.minutes) }}
              </span>
            </span>
            <span class="what">
              <span>{{ notification.name }}</span>
              <span v-if="notification.days.length < 7" class="more">
                {{ formatWeekdays(notification.days) }}
              </span>
              <span v-if="contentsOf(notification) !== ''" class="more">
                {{ contentsOf(notification) }}
              </span>
            </span>
          </span>
          <template #end>
            <Switch
              :checked="notification.notifies"
              :label="`Notify: ${notification.name} ${formatTime(notification.time)}`"
              @change="setNotifies(notification, $event)"
            />
          </template>
        </ListRow>
        <Alert v-if="saveError !== null">{{ saveError }}</Alert>
      </NotificationProblems>
      <PhoneLoadFailure
        v-if="!loaded && loadError !== null"
        :message="`Notifications didn't load: ${loadError}`"
        :retry="() => load(loadNotifications)"
      />
      <AddRow v-if="loaded" label="Add a notification" @add="adding = true" />
    </Section>
    <NotificationDialog
      v-if="adding"
      @added="onAdded"
      @close="adding = false"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.line {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
}
.when,
.what {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
// Fits "23 h 59 min", so the names line up.
.when {
  flex: 0 0 5rem;
}
.what {
  flex: 1;
}
.more {
  @include p.note;
}
</style>
