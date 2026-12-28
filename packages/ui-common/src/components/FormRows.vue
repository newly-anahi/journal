<script setup lang="ts">
import { ChevronDown, ChevronUp, X } from "lucide-vue-next";
import {
  computed,
  nextTick,
  reactive,
  ref,
  useSlots,
  useTemplateRef,
  watch,
} from "vue";

import { useKeyboardOpen } from "../composables/useKeyboardOpen";
import { type FormRowSpec, isRowShown } from "../formRows";
import Alert from "./Alert.vue";
import Icon from "./Icon.vue";
import IconButton from "./IconButton.vue";
import Switch from "./Switch.vue";

const TEXT_BOX = 'textarea, input[type="text"]';

// A form's fields past its name. `fixed` rows are on a card on top. Under it,
// one line of options: a tap puts that row on the card below, where it stays.
// Slots, by a row's key: its controls, and `<key>-under`, shown open or
// closed. `first` heads the top card.
// An `inPlace` row's slot is always shown. Others are words, opened by a tap.
// A row with `on` has a switch instead, which emits `switch`.
const props = defineProps<{ fixed?: FormRowSpec[]; rows: FormRowSpec[] }>();

const emit = defineEmits<{
  add: [key: string];
  remove: [key: string];
  switch: [key: string, on: boolean];
}>();

const slots = useSlots();

// ============= Which show =============

// The keys of optional rows once set: emptied, they keep their place.
const had = reactive(new Set<string>());
watch(
  () =>
    props.rows.filter((row) => row.value !== "" || row.problem !== undefined),
  (set) => set.forEach((row) => had.add(row.key)),
  { immediate: true },
);

const options = computed(() => props.rows.filter((row) => !row.stays));
// By place: the top card, then the one under the line.
const cards = computed(() => [
  { rows: props.fixed ?? [], headed: slots.first !== undefined },
  { rows: props.rows.filter((row) => isRowShown(row, had)), headed: false },
]);

// ============= Opening =============

// The key of the row opened by hand, one in each card.
// So opening one under the line moves nothing above it.
const open = ref<(string | null)[]>([null, null]);

const isOpen = (row: FormRowSpec) => {
  return open.value.includes(row.key) || row.problem !== undefined;
};

function toggle(place: number, key: string) {
  open.value[place] = open.value[place] === key ? null : key;
}

const root = useTemplateRef("root");

// Scrolls the row into view, once it's drawn.
async function reveal(key: string) {
  await nextTick();
  const row = root.value?.querySelector<HTMLElement>(`[data-row="${key}"]`);
  row?.scrollIntoView({ block: "nearest" });

  return row;
}

// A new problem may be off screen, with Save greyed out.
watch(
  () =>
    cards.value
      .flatMap((card) => card.rows)
      .filter((row) => row.problem !== undefined)
      .map((row) => row.key),
  (keys, before) => {
    const fresh = keys.find((key) => !before?.includes(key));
    if (fresh !== undefined) reveal(fresh);
  },
  { immediate: true },
);

const keyboardOpen = useKeyboardOpen();

// A tap on an option. It never takes anything off.
async function goTo(row: FormRowSpec) {
  const { key } = row;
  const isNew = !isRowShown(row, had);
  const isTyping = keyboardOpen.value;

  if (!row.inPlace && row.on === undefined) open.value[1] = key;
  had.add(key);
  // One switched off is switched on again.
  if (isNew || row.on === false) emit("add", key);

  const element = await reveal(key);
  // The cursor moves only where the keyboard is up already.
  if (!isTyping || !row.inPlace) return;

  // A checklist's empty box waits at the end.
  const boxes = element?.querySelectorAll<HTMLElement>(TEXT_BOX) ?? [];
  Array.from(boxes).at(-1)?.focus();
}
</script>

<template>
  <div ref="root" class="form-rows">
    <template v-for="(card, place) in cards" :key="place">
      <div v-if="card.headed || card.rows.length > 0" class="card">
        <div v-if="card.headed" class="first">
          <slot name="first" />
        </div>
        <div v-for="row in card.rows" :key="row.key" :data-row="row.key">
          <div v-if="row.on !== undefined" class="switched">
            <Icon :icon="row.icon" :size="20" class="mark" />
            <span class="value">{{ row.label }}</span>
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
              v-if="row.removable"
              :aria-label="`Remove ${row.label.toLowerCase()}`"
              @click="emit('remove', row.key)"
            >
              <Icon :icon="X" :size="20" />
            </IconButton>
          </div>
          <button
            v-else
            type="button"
            class="head"
            :aria-expanded="isOpen(row)"
            @click="toggle(place, row.key)"
          >
            <Icon :icon="row.icon" :size="20" class="mark" />
            <span class="said">{{ row.label }}</span>
            <span
              v-if="row.value === ''"
              class="value unset"
              aria-hidden="true"
            >
              {{ row.label }}
            </span>
            <span v-else class="value">{{ row.value }}</span>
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
            @focusin="open[place] = row.key"
          >
            <slot :name="row.key" />
            <Alert v-if="row.problem !== undefined">{{ row.problem }}</Alert>
          </div>
        </div>
      </div>
      <div v-if="place === 0 && options.length > 0" class="line">
        <!-- A press would take the cursor, closing the keyboard. -->
        <button
          v-for="row in options"
          :key="row.key"
          type="button"
          class="option"
          :class="{ set: row.value !== '' }"
          :aria-label="`${row.label}, ${row.value === '' ? 'not set' : 'set'}`"
          @mousedown.prevent
          @click="goTo(row)"
        >
          <Icon :icon="row.icon" :size="20" />
          <span class="word">
            <span>{{ row.short ?? row.label }}</span>
            <!-- Holds the room the bold word takes. -->
            <span class="room">{{ row.short ?? row.label }}</span>
          </span>
        </button>
      </div>
    </template>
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
// Equal parts, as the switch on top of a list.
.line {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  border: 1px solid var(--color-border-soft);
  border-radius: 14px;
  background: var(--color-surface-raised);
}
.option {
  @include m.bare;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.125rem;
  min-height: 52px;
  padding: 0.5rem 0 0.25rem;
  border-radius: inherit;
  font-size: 0.8125rem;
  text-align: center;
  overflow-wrap: anywhere;

  &.set {
    color: var(--color-accent-strong);
    font-weight: 600;
  }
}
.word {
  display: grid;
  max-width: 100%;

  > * {
    grid-area: 1 / 1;
    min-width: 0;
  }
}
.room {
  visibility: hidden;
  font-weight: 600;
}
</style>
