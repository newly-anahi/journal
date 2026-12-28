<script setup lang="ts">
import { ChevronDown, ChevronUp, X } from "lucide-vue-next";
import { computed, nextTick, ref, useSlots, useTemplateRef } from "vue";

import type { FormRowSpec } from "../formRows";
import Alert from "./Alert.vue";
import Icon from "./Icon.vue";
import IconButton from "./IconButton.vue";
import Switch from "./Switch.vue";

// A form's optional fields. A set one is a row on a card, which opens in place,
// one at a time. The rest are buttons under the cards.
// Slots, by a row's key: its controls (`close` shuts the row), and
// `<key>-under`, shown open or closed. `first` heads the first card.
// An `inPlace` row's slot is always shown, and takes no `close`.
// A row with `on` has a switch instead, which emits `switch`.
const props = defineProps<{ cards: FormRowSpec[][] }>();

const emit = defineEmits<{
  add: [key: string];
  remove: [key: string];
  switch: [key: string, on: boolean];
}>();

const slots = useSlots();

// The key of the row opened by hand.
const open = ref<string | null>(
  props.cards.flat().find((row) => row.startsOpen && row.value !== "")?.key ??
    null,
);

const isOpen = (row: FormRowSpec) => {
  return open.value === row.key || row.problem !== undefined;
};
const isShown = (row: FormRowSpec) => {
  return row.stays === true || row.value !== "" || isOpen(row);
};

// By place, so a card stays itself while another comes and goes.
const drawn = computed(() =>
  props.cards
    .map((rows, place) => ({
      place,
      rows: rows.filter(isShown),
      headed: place === 0 && slots.first !== undefined,
    }))
    .filter((card) => card.headed || card.rows.length > 0),
);
const unset = computed(() => props.cards.flat().filter((row) => !isShown(row)));

function toggle(key: string) {
  open.value = open.value === key ? null : key;
}

function close() {
  open.value = null;
}

const root = useTemplateRef("root");

// The cursor goes into the new row.
async function add(row: FormRowSpec) {
  const { key } = row;
  // A switch and an in-place row have nothing to open.
  if (row.on !== undefined || row.inPlace) {
    emit("add", key);
    return;
  }

  open.value = key;
  emit("add", key);

  await nextTick();
  const body = root.value?.querySelector(`[data-row="${key}"] .body`);
  body?.querySelector<HTMLElement>("input, textarea, select, button")?.focus();
}

function remove(key: string) {
  close();
  emit("remove", key);
}
</script>

<template>
  <div ref="root" class="form-rows">
    <div v-for="card in drawn" :key="card.place" class="card">
      <div v-if="card.headed" class="first">
        <slot name="first" />
      </div>
      <div v-for="row in card.rows" :key="row.key" :data-row="row.key">
        <div v-if="row.on !== undefined" class="switched">
          <Icon :icon="row.icon" :size="20" class="mark" />
          <span class="value">{{ row.value }}</span>
          <Switch
            :checked="row.on"
            :label="row.label"
            @change="emit('switch', row.key, $event)"
          />
        </div>
        <div v-else-if="row.inPlace" class="in-place">
          <Icon :icon="row.icon" :size="20" class="mark" />
          <div class="control">
            <slot :name="row.key" />
          </div>
          <IconButton
            v-if="!row.stays"
            :aria-label="`Remove ${row.label.toLowerCase()}`"
            @click="remove(row.key)"
          >
            <Icon :icon="X" :size="20" />
          </IconButton>
        </div>
        <button
          v-else
          type="button"
          class="head"
          :aria-expanded="isOpen(row)"
          @click="toggle(row.key)"
        >
          <Icon :icon="row.icon" :size="20" class="mark" />
          <span class="said">{{ row.label }}</span>
          <span v-if="row.value === ''" class="value unset" aria-hidden="true">
            {{ row.label }}
          </span>
          <span v-else class="value" :class="{ cut: row.oneLine }">
            {{ row.value }}
          </span>
          <Icon
            :icon="isOpen(row) ? ChevronUp : ChevronDown"
            :size="18"
            class="chevron"
          />
        </button>
        <slot :name="`${row.key}-under`" />
        <div v-if="row.inPlace && row.problem !== undefined" class="problem">
          <Alert>{{ row.problem }}</Alert>
        </div>
        <!-- Typing in it keeps it open once its problem is gone. -->
        <div
          v-if="!row.inPlace && isOpen(row)"
          class="body"
          @focusin="open = row.key"
        >
          <slot :name="row.key" :close="close" />
          <Alert v-if="row.problem !== undefined">{{ row.problem }}</Alert>
          <button
            v-if="!row.stays"
            type="button"
            class="remove"
            @click="remove(row.key)"
          >
            Remove
          </button>
        </div>
      </div>
    </div>
    <div v-if="unset.length > 0" class="adds">
      <button
        v-for="row in unset"
        :key="row.key"
        type="button"
        class="add"
        :aria-label="`Add ${row.label.toLowerCase()}`"
        @click="add(row)"
      >
        <Icon :icon="row.icon" :size="18" />
        {{ row.label }}
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/mixins" as m;
@use "../styles/responsive" as r;

.form-rows {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.card {
  padding: 0 0.75rem;
  border: 1px solid var(--color-border-soft);
  border-radius: 14px;
  background: var(--color-surface-raised);

  > :not(:last-child) {
    border-bottom: 1px solid var(--color-border-soft);
  }
}
.first {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-block: 0.75rem;
}
.head {
  @include m.bare;
  @include m.row;
  padding-block: 0.5rem;
}
.switched {
  @include m.row;
}
.mark {
  flex-shrink: 0;
  color: var(--color-flower);
}
.in-place {
  @include m.row;
  align-items: flex-start;
  padding-block: 0.5rem;

  // Level with the first line of the control, 44px tall.
  > .mark {
    margin-top: 0.75rem;
  }

  .icon-button {
    width: r.$touch-target;
    height: r.$touch-target;
  }
}
.control {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  gap: 0.5rem;
  min-width: 0;
  min-height: r.$touch-target;
}
// Under the control, past the icon.
.problem {
  padding: 0 0 0.5rem 2rem;
}
// Off screen, for a screen reader.
.said {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.value {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  white-space: pre-line;

  &.cut {
    -webkit-line-clamp: 1;
  }

  &.unset {
    color: var(--color-text-muted);
  }
}
.chevron {
  flex-shrink: 0;
  color: var(--color-accent-strong);
}
.body {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding-bottom: 0.5rem;
}
.remove {
  @include m.bare;
  align-self: flex-end;
  min-width: r.$touch-target;
  min-height: r.$touch-target;
  color: var(--color-accent-strong);
  font-size: 0.875rem;
  text-align: right;
}
.adds {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.add {
  @include m.bare;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  min-height: r.$touch-target;
  padding-inline: 0.75rem;
  border: 1px solid var(--color-border-soft);
  border-radius: 999px;
  font-size: 0.875rem;

  svg {
    color: var(--color-accent-strong);
  }
}
</style>
