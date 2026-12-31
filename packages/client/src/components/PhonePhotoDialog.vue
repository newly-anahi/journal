<script setup lang="ts">
import { Alert, Button, Confirm, Modal } from "@journal/ui-common";
import { computed, nextTick, useTemplateRef, watch } from "vue";

import { usePhotoZoom } from "../composables/usePhotoZoom";
import type { DayPhoto } from "../composables/usePhotos";
import { useSnapRow } from "../composables/useSnapRow";
import RetryButton from "./RetryButton.vue";

// The day's photos whole, one per swipe, with what can be done with the shown
// one. Emits intent, owns no data. Mounted only while open.
const props = defineProps<{
  photos: DayPhoto[];
  /** The one shown: one of `photos`. */
  photo: DayPhoto;
  /** Names the photo at a place, from 1. */
  titleOf: (place: number) => string;
  /** Image URLs by photo id. */
  urls: ReadonlyMap<string, string>;
  /** The photos whose image didn't load. */
  unloaded: ReadonlySet<string>;
  error: string | null;
  downloading: boolean;
}>();

const emit = defineEmits<{
  /** A swipe settled on another photo. */
  show: [id: string];
  close: [];
  download: [];
  remove: [];
  retry: [];
  /** Load a photo's image again. */
  reload: [id: string];
}>();

const index = computed(() =>
  props.photos.findIndex((item) => item.id === props.photo.id),
);
const title = computed(() => props.titleOf(index.value + 1));

// ============= Scrolling =============

const row = useTemplateRef("row");
const total = computed(() => props.photos.length);

const { shownSlide, scrollToSlide, settle, onScroll } = useSnapRow(
  row,
  total,
  (slide) => {
    const shown = props.photos.at(slide);
    if (shown && shown.id !== props.photo.id) emit("show", shown.id);
  },
);

// Opens on the photo, and keeps it in view as the list changes.
watch(
  [index, total],
  async () => {
    await nextTick();
    if (shownSlide() !== index.value) scrollToSlide(index.value, "instant");
  },
  { immediate: true, flush: "post" },
);

// ============= Zooming =============

const {
  isZoomed,
  styleOf,
  onTouchStart,
  onTouchMove,
  onTouchEnd,
  onTouchCancel,
} = usePhotoZoom({ shownId: () => props.photo.id, row: () => row.value });
</script>

<template>
  <Modal :model-value="true" :title="title" @update:model-value="emit('close')">
    <div class="phone-photo-dialog">
      <div
        ref="row"
        class="slides"
        :data-zoomed="isZoomed || undefined"
        @scroll.passive="onScroll"
        @scrollend="settle"
      >
        <div v-for="(item, i) in photos" :key="item.id" class="slide">
          <div
            v-if="urls.has(item.id)"
            class="frame"
            :data-zoomed="(isZoomed && item.id === photo.id) || undefined"
            @touchstart="onTouchStart($event, item.id)"
            @touchmove="onTouchMove"
            @touchend="onTouchEnd"
            @touchcancel="onTouchCancel"
          >
            <img
              :src="urls.get(item.id)"
              :alt="titleOf(i + 1)"
              :style="styleOf(item.id)"
              class="image"
              draggable="false"
            />
          </div>
          <template v-else-if="unloaded.has(item.id)">
            <p class="status" role="status">Didn't load</p>
            <RetryButton @click="emit('reload', item.id)" />
          </template>
          <p v-else class="status" role="status">Loading...</p>
        </div>
      </div>
      <Alert v-if="error !== null">{{ error }}</Alert>

      <template v-if="photo.unsent">
        <p v-if="photo.unsent.error === null" class="status" role="status">
          Saving...
        </p>
        <template v-else>
          <p class="status" role="status">Not saved</p>
          <div class="actions">
            <RetryButton @click="emit('retry')" />
            <Confirm
              title="Delete the photo?"
              message="It was never saved here. It stays in the phone's gallery."
              confirm-label="Delete"
              variant="danger"
            >
              <Button variant="danger" @click="emit('remove')">Delete</Button>
            </Confirm>
          </div>
        </template>
      </template>
      <div v-else class="actions">
        <Button :disabled="downloading" @click="emit('download')">
          Download
        </Button>
        <Confirm
          title="Delete the photo?"
          message="It will be gone from the journal."
          confirm-label="Delete"
          variant="danger"
        >
          <Button variant="danger" @click="emit('remove')">Delete</Button>
        </Confirm>
      </div>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-photo-dialog {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.slides {
  display: flex;
  flex-shrink: 0;
  // Out to the dialog's edges, past its padding.
  margin-inline: -1.5rem;
  overflow-x: auto;
  overflow-y: hidden;
  scroll-snap-type: x mandatory;
  overscroll-behavior-x: contain;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
  // The next photo waits until this one is whole.
  &[data-zoomed] {
    touch-action: pan-y;
  }
}
.slide {
  display: flex;
  flex: 0 0 100%;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  // All the dialog's room beside its title and buttons, a short screen's aside.
  height: max(12rem, 100dvh - 18rem);
  min-width: 0;
  scroll-snap-align: start;
  scroll-snap-stop: always;
}
.frame {
  width: 100%;
  height: 100%;
  overflow: hidden;
  // Two fingers are ours, never the browser's own zoom.
  touch-action: pan-x pan-y;

  &[data-zoomed] {
    touch-action: none;
  }
}
.image {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.status {
  @include p.note;
  margin: 0;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;

  .button {
    min-height: 44px;
  }
}
</style>
