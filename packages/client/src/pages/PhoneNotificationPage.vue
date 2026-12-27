<script setup lang="ts">
import {
  AddRow,
  Alert,
  Confirm,
  Icon,
  IconButton,
  ListRow,
  Section,
  Switch,
} from "@journal/ui-common";
import { Calendar, Trash2, X } from "lucide-vue-next";
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import { blockTime } from "../blockTime";
import NotificationDialog from "../components/NotificationDialog.vue";
import NotificationHabitsDialog from "../components/NotificationHabitsDialog.vue";
import NotificationProblems from "../components/NotificationProblems.vue";
import PhoneLoadFailure from "../components/PhoneLoadFailure.vue";
import PhoneNotSaved from "../components/PhoneNotSaved.vue";
import PhoneScreen from "../components/PhoneScreen.vue";
import { useAction } from "../composables/useAction";
import { useHabits } from "../composables/useHabits";
import { useLoad } from "../composables/useLoad";
import { useNotifications } from "../composables/useNotifications";
import { usePhoneBack } from "../composables/usePhoneBack";
import { formatTimeRange, formatWeekdays } from "../dates";
import { endAfter } from "../notificationEnd";
import {
  chosenHabitIds,
  type NotificationFields,
  notifiedHabits,
} from "../notifications";

// One notification: when it is, whether it rings, and what it holds.
const route = useRoute();
const back = usePhoneBack();
const {
  notifications,
  loaded,
  loadNotifications,
  updateNotification,
  removeNotification,
} = useNotifications();

const { error: loadError, load } = useLoad();
if (!loaded.value) load(loadNotifications);

const { habits, loaded: habitsLoaded, loadHabits } = useHabits();
const { error: habitsError, load: loadHabitList } = useLoad();
if (!habitsLoaded.value) loadHabitList(loadHabits);

const notificationId = String(route.params.id);
const notification = computed(() =>
  notifications.value.find((n) => n.id === notificationId),
);

const when = computed(() => {
  if (notification.value === undefined) return "";

  const { time, minutes } = notification.value;
  return formatTimeRange(time, endAfter(time, minutes));
});
const held = computed(() =>
  notification.value ? notifiedHabits(notification.value, habits.value) : [],
);
const hasHabits = computed(() => habits.value.some((h) => h.active));

// ============= Dialogs =============

// Whether the name's, time's and days' dialog is open.
const editing = ref(false);
// Whether "Choose habits" is open.
const choosing = ref(false);

// ============= Saving =============

// A save that fails leaves the list, and so the screen, as it was.
const { error: saveError, attempt } = useAction();

// One removal at a time: each sends the habits left.
const takingOut = ref(false);

function change(changes: Partial<NotificationFields>) {
  return attempt(() => updateNotification(notificationId, changes));
}

async function takeOut(habitId: string) {
  if (takingOut.value) return;

  takingOut.value = true;
  await attempt(() =>
    updateNotification(notificationId, (current) => {
      const active = notifiedHabits(current, habits.value).map((h) => h.id);
      const left = active.filter((id) => id !== habitId);
      // As the dialog saves: stopped ones stay, deleted ones go.
      const habitIds = chosenHabitIds(current.habitIds, habits.value, left);

      return { habitIds };
    }),
  );
  takingOut.value = false;
}

// ============= Calendar =============

function addToCalendar() {
  if (notification.value === undefined) return;

  const { name, time, minutes, days } = notification.value;
  if (minutes === null) return;

  attempt(() => blockTime(name, { time, minutes, days }));
}

// ============= Delete =============

const { error: removeError, attemptOnce } = useAction();

const removing = ref(false);

const deleteMessage = computed(() => {
  const names = held.value.map((habit) => habit.text);

  return names.length > 0
    ? `No longer reminds you of: ${names.join(", ")}`
    : "";
});

async function remove() {
  if (removing.value) return;

  removing.value = true;
  const removed = await attemptOnce(notificationId, () =>
    removeNotification(notificationId),
  );
  removing.value = false;
  // The reader may have left already.
  if (removed && route.params.id === notificationId) back();
}
</script>

<template>
  <PhoneScreen class="phone-notification">
    <PhoneLoadFailure
      v-if="!loaded && loadError !== null"
      :message="`Notifications didn't load: ${loadError}`"
      :retry="() => load(loadNotifications)"
    />
    <p v-else-if="!loaded" class="note">Loading...</p>
    <p v-else-if="!notification" class="note">This notification was deleted</p>
    <template v-else>
      <p v-if="removing" class="note" role="status">Deleting...</p>
      <PhoneNotSaved
        v-if="removeError !== null"
        message="Not deleted."
        @retry="remove"
      />
      <Alert v-if="saveError !== null">{{ saveError }}</Alert>
      <NotificationProblems />
      <Section>
        <ListRow opens @open="editing = true">
          <span class="name">{{ notification.name }}</span>
          <template #below>
            <span>{{ when }}</span>
            <span>{{ formatWeekdays(notification.days) }}</span>
          </template>
        </ListRow>
      </Section>
      <Section>
        <ListRow>
          Notify
          <template #end>
            <Switch
              :checked="notification.notifies"
              label="Notify"
              @change="change({ notifies: $event })"
            />
          </template>
        </ListRow>
        <button
          v-if="notification.minutes !== null"
          type="button"
          class="calendar"
          @click="addToCalendar"
        >
          <Icon :icon="Calendar" :size="18" />
          Add to calendar
        </button>
      </Section>
      <Section title="Habits">
        <PhoneLoadFailure
          v-if="!habitsLoaded && habitsError !== null"
          :message="`Habits didn't load: ${habitsError}`"
          :retry="() => loadHabitList(loadHabits)"
        />
        <p v-else-if="!habitsLoaded" class="line">Loading...</p>
        <template v-else>
          <ListRow v-for="habit in held" :key="habit.id">
            {{ habit.text }}
            <template #end>
              <IconButton
                :aria-label="`Take out ${habit.text}`"
                :disabled="takingOut"
                @click="takeOut(habit.id)"
              >
                <Icon :icon="X" :size="20" />
              </IconButton>
            </template>
          </ListRow>
          <AddRow
            v-if="hasHabits"
            label="Choose habits"
            :disabled="takingOut"
            @add="choosing = true"
          />
          <p v-else class="line">Add a habit first, in Lists</p>
        </template>
      </Section>
      <Section title="Todos">
        <ListRow>
          Today's todos
          <template #end>
            <Switch
              :checked="notification.todos"
              label="Today's todos"
              @change="change({ todos: $event })"
            />
          </template>
        </ListRow>
      </Section>

      <NotificationDialog
        v-if="editing"
        :notification="notification"
        @close="editing = false"
      />
      <NotificationHabitsDialog
        v-if="choosing"
        :notification="notification"
        @close="choosing = false"
      />
      <Teleport defer to="#phone-bar-slot">
        <Confirm
          title="Delete this notification?"
          :message="deleteMessage"
          confirm-label="Delete"
          variant="danger"
        >
          <IconButton
            variant="danger"
            aria-label="Delete this notification"
            @click="remove"
          >
            <Icon :icon="Trash2" :size="20" />
          </IconButton>
        </Confirm>
      </Teleport>
    </template>
  </PhoneScreen>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-notification {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.name {
  font-family: var(--font-serif);
  font-size: 1.25rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.note {
  @include p.screen-note;
}
.calendar {
  @include p.link;
  display: flex;
  width: 100%;
  min-height: 48px;
  gap: 0.25rem;
}
.line {
  @include p.note;
  margin: 0;
  padding-block: 0.75rem;
}
</style>
