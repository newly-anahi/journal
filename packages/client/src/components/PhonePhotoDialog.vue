<script setup lang="ts">
import { Alert, Button, Confirm, Modal } from "@journal/ui-common";

import type { DayPhoto } from "../composables/usePhotos";
import RetryButton from "./RetryButton.vue";

// One photo whole, with what can be done with it. Emits intent, owns no data.
// Mounted only while open.
defineProps<{
  photo: DayPhoto;
  title: string;
  url: string | undefined;
  /** The image didn't load. */
  failed: boolean;
  error: string | null;
  downloading: boolean;
}>();

const emit = defineEmits<{
  close: [];
  download: [];
  remove: [];
  retry: [];
}>();
</script>

<template>
  <Modal :model-value="true" :title="title" @update:model-value="emit('close')">
    <div class="phone-photo-dialog">
      <img v-if="url !== undefined" :src="url" :alt="title" class="image" />
      <p v-else class="status" role="status">
        {{ failed ? "Didn't load" : "Loading..." }}
      </p>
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
.image {
  width: 100%;
  // Leaves room for the dialog's title and buttons.
  max-height: calc(100dvh - 18rem);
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
