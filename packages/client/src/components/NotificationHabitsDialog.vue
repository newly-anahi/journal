<script setup lang="ts">
import { Chip, FormDialog } from "@journal/ui-common";
import { computed, ref } from "vue";

import { useAction } from "../composables/useAction";
import { useHabits } from "../composables/useHabits";
import { useNotifications } from "../composables/useNotifications";
import { chosenHabitIds, type JournalNotification } from "../notifications";
import { sortHabits } from "../sort";

// Every active habit to pick. Mounted only while open.
const props = defineProps<{ notification: JournalNotification }>();

const emit = defineEmits<{ close: [] }>();

const { updateNotification } = useNotifications();
const { habits } = useHabits();
const { error, attemptOnce } = useAction();

const choices = computed(() =>
  sortHabits(habits.value.filter((h) => h.active)),
);
const picked = ref(
  choices.value
    .filter((h) => props.notification.habitIds.includes(h.id))
    .map((h) => h.id),
);

function toggle(id: string) {
  picked.value = picked.value.includes(id)
    ? picked.value.filter((other) => other !== id)
    : [...picked.value, id];
}

const saving = ref(false);

async function save() {
  const { id, habitIds } = props.notification;
  const chosen = chosenHabitIds(habitIds, habits.value, picked.value);

  saving.value = true;
  const saved = await attemptOnce(id, () =>
    updateNotification(id, { habitIds: chosen }),
  );
  saving.value = false;
  if (saved) emit("close");
}
</script>

<template>
  <FormDialog
    title="Choose habits"
    :saving="saving"
    can-save
    :error="error"
    @save="save"
    @close="emit('close')"
  >
    <div class="pills">
      <Chip
        v-for="habit in choices"
        :key="habit.id"
        :active="picked.includes(habit.id)"
        :aria-pressed="picked.includes(habit.id)"
        @click="toggle(habit.id)"
      >
        {{ habit.text }}
      </Chip>
    </div>
  </FormDialog>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.pills {
  @include p.pills;
}
</style>
