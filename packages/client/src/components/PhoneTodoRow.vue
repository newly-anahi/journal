<script setup lang="ts">
import { computed, ref } from "vue";

import type { Task } from "../api";
import { taskChanges, useTasks } from "../composables/useTasks";
import MapLink from "./MapLink.vue";
import PhoneNotSaved from "./PhoneNotSaved.vue";
import PhoneTick from "./PhoneTick.vue";

// One todo. A tick dates it `date`, and shows before the server answers.
const props = defineProps<{ task: Task; date: string; note?: string }>();

defineEmits<{ open: [] }>();

const { changeTask, latestTask, retryRemove, isDeleteFailed } = useTasks();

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

const description = computed(() => props.task.description?.trim() ?? "");
const location = computed(() => props.task.location?.trim() ?? "");

function tick(next: boolean) {
  return changeTask(props.task.id, { done_date: next ? props.date : null });
}

// ============= Checklist =============

const checklist = computed(() => latestTask(props.task).checklist);
const doneCount = computed(
  () => checklist.value.filter((item) => item.done).length,
);
const expanded = ref(false);

// Made from the list with any tick still on its way.
function tickItem(index: number, done: boolean) {
  const items = latestTask(props.task).checklist.map((item, i) =>
    i === index ? { ...item, done } : item,
  );
  return changeTask(props.task.id, { checklist: items });
}
</script>

<template>
  <div class="phone-todo-row">
    <div class="line">
      <PhoneTick
        :checked="done"
        :label="task.text"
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
          <span class="title">{{ task.text }}</span>
          <span v-if="description !== ''" class="description">
            {{ description }}
          </span>
        </span>
        <small v-if="note !== undefined" class="note">{{ note }}</small>
        <span class="chevron" aria-hidden="true">&#8250;</span>
      </button>
    </div>
    <template v-if="checklist.length > 0">
      <button
        type="button"
        class="count"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        {{ doneCount }} of {{ checklist.length }}
      </button>
      <ul v-if="expanded" class="items">
        <li v-for="(item, index) in checklist" :key="index" class="item">
          <PhoneTick
            :checked="item.done"
            :label="item.text"
            @change="tickItem(index, $event)"
          />
          <span class="item-text" :class="{ done: item.done }">
            {{ item.text }}
          </span>
        </li>
      </ul>
    </template>
    <MapLink v-if="location !== ''" :location="location" />
    <PhoneNotSaved v-if="failed" @retry="taskChanges.flush(task.id)" />
    <PhoneNotSaved
      v-if="isDeleteFailed(task.id)"
      message="Not deleted."
      @retry="retryRemove(task.id)"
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
.map-link,
.count,
.items {
  margin-left: calc(#{r.$touch-target} - 0.75rem);
}
.count {
  @include p.link;
  display: flex;
}
.items {
  margin-block: 0;
  padding: 0;
  list-style: none;
}
.item {
  @include p.row;
}
.item-text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;

  &.done {
    color: var(--color-text-muted);
    text-decoration: line-through;
  }
}
.note {
  @include p.note;
  flex-shrink: 0;
}
.chevron {
  @include p.chevron;
}
</style>
