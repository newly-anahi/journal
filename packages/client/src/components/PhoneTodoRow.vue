<script setup lang="ts">
import { computed } from "vue";

import type { Task } from "../api";
import {
  detailsOf,
  taskChanges,
  taskDetailsDrafts,
  taskTextDrafts,
  useTasks,
} from "../composables/useTasks";
import MapLink from "./MapLink.vue";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhoneTick from "./PhoneTick.vue";

// One todo. A tick dates it `date`, and shows before the server answers.
const props = defineProps<{ task: Task; date: string; note?: string }>();

defineEmits<{ open: [] }>();

const { changeTask, retryRemove, isDeleteFailed } = useTasks();

// A change that failed shows as not made, until a retry works.
const failed = computed(() => taskChanges.errorOf(props.task.id) !== null);
// The tick on its way.
const pending = computed(() =>
  failed.value ? undefined : taskChanges.get(props.task.id)?.done_date,
);
const done = computed(() => {
  const doneDate =
    pending.value === undefined ? props.task.done_date : pending.value;
  return doneDate !== null;
});

const text = computed(
  () => taskTextDrafts.get(props.task.id) ?? props.task.text,
);
const details = computed(() => detailsOf(props.task));

function tick(next: boolean) {
  return changeTask(props.task.id, { done_date: next ? props.date : null });
}
</script>

<template>
  <div class="phone-todo-row">
    <div class="line">
      <PhoneTick
        :checked="done"
        :label="text"
        :disabled="pending !== undefined"
        @change="tick"
      />
      <button
        type="button"
        class="text"
        :class="{ done }"
        @click="$emit('open')"
      >
        <span class="body">
          <span class="title">{{ text }}</span>
          <span v-if="details.description.trim() !== ''" class="description">
            {{ details.description.trim() }}
          </span>
        </span>
        <small v-if="note !== undefined" class="note">{{ note }}</small>
        <span class="chevron" aria-hidden="true">&#8250;</span>
      </button>
    </div>
    <MapLink
      v-if="details.location.trim() !== ''"
      :location="details.location"
    />
    <PhoneNotSaved v-if="failed" @retry="taskChanges.flush(task.id)" />
    <PhoneNotSaved
      v-if="isDeleteFailed(task.id)"
      message="Not deleted."
      @retry="retryRemove(task.id)"
    />
    <PhoneNotSaved
      v-if="taskTextDrafts.errorOf(task.id) !== null"
      @retry="taskTextDrafts.flush(task.id)"
    />
    <PhoneNotSaved
      v-if="taskDetailsDrafts.errorOf(task.id) !== null"
      @retry="taskDetailsDrafts.flush(task.id)"
    />
  </div>
</template>

<style scoped lang="scss">
@use "@journal/ui-common/responsive" as r;
@use "../styles/phone" as p;

.line {
  @include p.row;
}
.text {
  @include p.bare;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: 1;
  min-width: 0;
  min-height: 48px;
  overflow-wrap: anywhere;

  &.done {
    color: var(--color-text-muted);
  }
}
.body {
  flex: 1;
  min-width: 0;
}
// The line-through is on the title alone: a child can't undo its parent's.
.title,
.description {
  display: block;
}
.done .title {
  text-decoration: line-through;
}
// The first line only, cut with an ellipsis.
.description {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
  overflow: hidden;
  white-space: pre-line;
  @include p.note;
}
// Starts where the text does: past the tick, its margins and the row's gap.
.map-link {
  margin-left: calc(#{r.$touch-target} - 0.75rem);
}
.note {
  @include p.note;
  flex-shrink: 0;
}
.chevron {
  @include p.chevron;
}
</style>
