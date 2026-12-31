<script setup lang="ts">
import { Alert, Button, Confirm, Modal } from "@journal/ui-common";
import { computed, nextTick, useTemplateRef, watch } from "vue";

import { usePhotoBars } from "../composables/usePhotoBars";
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
} = usePhotoZoom({
  shownId: () => props.photo.id,
  row: () => row.value,
  place: () => ({ slide: index.value, total: total.value }),
  go: scrollToSlide,
});

// ============= Bars =============

const head = useTemplateRef("head");
const foot = useTemplateRef("foot");
const { room, barProps } = usePhotoBars([head, foot], isZoomed);
</script>

<template>
  <Modal
    :model-value="true"
    :title="title"
    full-screen
    @update:model-value="emit('close')"
  >
    <div class="phone-photo-dialog" :style="{ '--bar-room': `${room}px` }">
      <div
        ref="row"
        class="slides"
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
      <div ref="head" class="head" v-bind="barProps">
        <h2 class="title">{{ title }}</h2>
      </div>
      <div ref="foot" class="foot" v-bind="barProps">
        <Alert v-if="error !== null">{{ error }}</Alert>
        <!-- One row in every state, so the photo keeps its height. -->
        <div class="actions">
          <Button class="close" @click="emit('close')">Close</Button>
          <template v-if="photo.unsent">
            <p v-if="photo.unsent.error === null" class="status" role="status">
              Saving...
            </p>
            <template v-else>
              <p class="status" role="status">Not saved</p>
              <RetryButton @click="emit('retry')" />
              <Confirm
                title="Delete the photo?"
                message="It was never saved here. It stays in the phone's gallery."
                confirm-label="Delete"
                variant="danger"
              >
                <Button variant="danger" @click="emit('remove')">Delete</Button>
              </Confirm>
            </template>
          </template>
          <template v-else>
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
          </template>
        </div>
      </div>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
@use "../styles/phone" as p;

.phone-photo-dialog {
  position: relative;
  flex: 1;
  min-height: 0;
  color: var(--color-text);
}
// The entire screen, and never another size: the bars lie over it.
.slides {
  position: absolute;
  inset: 0;
  display: flex;
  overflow-x: auto;
  overflow-y: hidden;
  scroll-snap-type: x mandatory;
  overscroll-behavior-x: contain;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}
.slide {
  display: flex;
  flex: 0 0 100%;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 0;
  min-height: 0;
  scroll-snap-align: start;
  scroll-snap-stop: always;
}
.frame {
  position: relative;
  flex: 1;
  align-self: stretch;
  min-height: 0;
  overflow: hidden;
  // Two fingers are ours, never the browser's own zoom.
  touch-action: pan-x pan-y;

  &[data-zoomed] {
    touch-action: none;
  }
}
// Its box is the whole photo's room, in the frame's middle.
.image {
  position: absolute;
  top: var(--bar-room);
  left: 0;
  width: 100%;
  height: calc(100% - 2 * var(--bar-room));
  object-fit: contain;
}
.status {
  @include p.note;
  margin: 0;
}
.head,
.foot {
  position: absolute;
  right: 0;
  left: 0;
  padding-left: var(--safe-area-inset-left, env(safe-area-inset-left));
  padding-right: var(--safe-area-inset-right, env(safe-area-inset-right));
  // Shown again at once, hidden only once it has faded.
  transition:
    opacity 150ms ease,
    visibility 150ms;

  &[inert] {
    opacity: 0;
    visibility: hidden;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
}
// As a form's title.
.head {
  top: 0;
  padding-top: var(--safe-area-inset-top, env(safe-area-inset-top));
  background: var(--color-bg);
}
.title {
  display: flex;
  align-items: center;
  min-height: 52px;
  margin: 0;
  padding: 0.25rem 1rem 0;
  font-size: 1.0625rem;
  font-weight: 600;
}
// Under the photo, as a form's buttons are.
.foot {
  bottom: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-top: 0.5rem;
  padding-left: calc(
    0.75rem + var(--safe-area-inset-left, env(safe-area-inset-left))
  );
  padding-right: calc(
    0.75rem + var(--safe-area-inset-right, env(safe-area-inset-right))
  );
  padding-bottom: calc(
    0.5rem + var(--safe-area-inset-bottom, env(safe-area-inset-bottom))
  );
  background: var(--color-surface-raised);
  border-top: 1px solid var(--color-border-soft);
}
.actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;

  .button {
    min-height: 44px;
  }
  .close {
    margin-right: auto;
  }
}
</style>
