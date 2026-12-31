<script setup lang="ts">
import { Alert } from "@journal/ui-common";
import { computed, ref, useTemplateRef } from "vue";

import { injectPhotos, type DayPhoto } from "../composables/usePhotos";
import PhoneLoadFailure from "./PhoneLoadFailure.vue";
import PhonePhotoDialog from "./PhonePhotoDialog.vue";

// A day's photos in squares, one opens whole in a dialog. `pick` adds more.
const props = defineProps<{ date: string }>();

const {
  items,
  loadError,
  retryLoad,
  error,
  downloading,
  urls,
  unloaded,
  loadImage,
  adding,
  add,
  sendUpload,
  discardUnsent,
  downloadPhoto,
  removePhoto,
} = injectPhotos();

// ============= Adding =============

const picker = useTemplateRef("picker");

defineExpose({ pick: () => picker.value?.click() });

function onPicked() {
  const input = picker.value!;
  const files = [...(input.files ?? [])];
  // So the same photo can be picked again.
  input.value = "";

  if (files.length > 0) add(files);
}

const unreadable = computed(() => {
  const count = adding.value?.unreadable ?? 0;
  if (count === 0) return null;

  return count === 1
    ? "1 photo can't be read"
    : `${count} photos can't be read`;
});

// ============= Grid and dialog =============

const openedId = ref<string | null>(null);
// Its place among the day's, from 1: 0 once it's gone.
const openedPlace = computed(
  () => items.value.findIndex((item) => item.id === openedId.value) + 1,
);
const opened = computed(() => items.value[openedPlace.value - 1]);

const titleOf = (place: number) => `Photo ${place} of ${items.value.length}`;

const stateOf = (item: DayPhoto): string | null => {
  if (unloaded.has(item.id)) return "Didn't load";
  if (!urls.has(item.id)) return "Loading...";
  if (!item.unsent) return null;

  return item.unsent.error === null ? "Saving..." : "Not saved";
};

const labelOf = (item: DayPhoto, place: number) => {
  const state = stateOf(item);

  return state === null ? titleOf(place) : `${titleOf(place)}, ${state}`;
};

// A tap on a square, or a swipe in the dialog.
function show(id: string) {
  if (unloaded.has(id)) loadImage(id);

  error.value = null;
  openedId.value = id;
}

function downloadOpened() {
  const name = `${props.date}-photo-${openedPlace.value}`;
  downloadPhoto(opened.value!.id, name);
}

// An unsent one is only on this device.
function removeOpened() {
  const photo = opened.value!;
  openedId.value = null;
  if (photo.unsent) discardUnsent(photo.id);
  else removePhoto(photo.id);
}
</script>

<template>
  <div class="phone-day-photos">
    <PhoneLoadFailure
      v-if="loadError !== null"
      :message="`Photos didn't load: ${loadError}`"
      :retry="retryLoad"
    />
    <ul v-if="items.length > 0" class="grid">
      <li v-for="(item, i) in items" :key="item.id">
        <button
          type="button"
          class="square"
          :class="{ unsent: item.unsent }"
          :aria-label="labelOf(item, i + 1)"
          @click="show(item.id)"
        >
          <img v-if="urls.has(item.id)" :src="urls.get(item.id)" alt="" />
          <span v-if="stateOf(item) !== null" class="state">
            {{ stateOf(item) }}
          </span>
        </button>
      </li>
    </ul>
    <p v-if="adding && adding.done < adding.total" class="line" role="status">
      Adding {{ adding.done + 1 }} of {{ adding.total }}...
    </p>
    <p v-if="unreadable !== null" class="line" role="status">
      {{ unreadable }}
    </p>
    <Alert v-if="error !== null && !opened">{{ error }}</Alert>
    <input
      ref="picker"
      type="file"
      accept="image/*"
      multiple
      hidden
      @change="onPicked"
    />

    <PhonePhotoDialog
      v-if="opened"
      :photos="items"
      :photo="opened"
      :title-of="titleOf"
      :urls="urls"
      :unloaded="unloaded"
      :error="error"
      :downloading="downloading"
      @show="show"
      @close="openedId = null"
      @download="downloadOpened"
      @remove="removeOpened"
      @retry="sendUpload(opened.unsent!)"
      @reload="loadImage"
    />
  </div>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.25rem;
  margin: 0;
  padding: 0.75rem 0;
  border-bottom: 1px solid var(--color-border-soft);
  list-style: none;
}
.square {
  @include p.bare;
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: var(--radius-sm);
  background: var(--color-border-soft);

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  &.unsent img {
    opacity: 0.5;
  }
}
.state {
  @include p.note;
  position: absolute;
  inset: auto 0 0;
  padding: 0.25rem;
  background: var(--color-surface-raised);
  color: var(--color-text);
  text-align: center;
}
.line {
  @include p.note;
  margin: 0;
  padding: 0.5rem 0;
}
</style>
